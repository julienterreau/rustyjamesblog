import "server-only";
import { neon, neonConfig, Pool } from "@neondatabase/serverless";
import type { VisitRow } from "@/lib/visits/types";

type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<Record<string, unknown>[]>;

type VisitSqlRow = {
  id: string;
  occurred_at: string | Date;
  path: string;
  country: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  device: string | null;
  client: string | null;
  source: string | null;
  visitor_id: string;
  duration_sec: number | null;
  article_title: string | null;
  article_category: string | null;
  article_slug: string | null;
};

let sqlClient: Sql | null = null;
let ready: Promise<void> | null = null;

function databaseUrl() {
  const raw = process.env.DATABASE_URL?.trim() ?? "";
  return raw.replace(/^["']|["']$/g, "");
}

export function visitsSql(): Sql {
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL est absent.");
  sqlClient ??= connect(url);
  return sqlClient;
}

function connect(url: string): Sql {
  if (new URL(url).hostname.endsWith(".neon.tech")) return neon(url);

  // PostgreSQL du VPS : le proxy de Coolify (neondatabase/wsproxy) n'accepte que les WebSockets, sur /v1.
  neonConfig.wsProxy = (host) => `${host}/v1`;
  neonConfig.pipelineConnect = false;
  const pool = new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 10_000, query_timeout: 20_000 });
  // Sans écouteur, la coupure d'une connexion inactive arrêterait le serveur.
  pool.on("error", () => console.warn("Connexion à la base interrompue."));
  return async (strings, ...values) => {
    const text = strings.reduce((query, part, index) => `${query}$${index}${part}`);
    return (await pool.query(text, values)).rows;
  };
}

export function ensureVisitsTable() {
  if (!ready) {
    ready = (async () => {
      const sql = visitsSql();
      await sql`
        CREATE TABLE IF NOT EXISTS visits (
          id text PRIMARY KEY,
          occurred_at timestamptz NOT NULL,
          path text NOT NULL,
          country text,
          city text,
          latitude double precision,
          longitude double precision,
          device text,
          client text,
          source text,
          utm_source text,
          utm_medium text,
          utm_campaign text,
          visitor_id text NOT NULL,
          duration_sec integer,
          article_title text,
          article_category text,
          article_slug text
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS visits_occurred_at_idx ON visits (occurred_at DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS visits_visitor_occurred_idx ON visits (visitor_id, occurred_at DESC)`;
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

export function toVisitRow(row: VisitSqlRow): VisitRow {
  const occurred = row.occurred_at instanceof Date ? row.occurred_at.toISOString() : new Date(row.occurred_at).toISOString();
  return {
    occurredAt: occurred,
    path: row.path,
    country: row.country,
    city: row.city,
    latitude: row.latitude,
    longitude: row.longitude,
    device: row.device,
    client: row.client,
    source: row.source,
    visitorId: row.visitor_id,
    durationSec: row.duration_sec,
    articleTitle: row.article_title,
    articleCategory: row.article_category,
    articleSlug: row.article_slug,
  };
}

export async function insertVisit(visit: {
  id: string;
  occurredAt: string;
  path: string;
  country: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  device: string | null;
  client: string | null;
  source: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  visitorId: string;
  articleTitle: string | null;
  articleCategory: string | null;
  articleSlug: string | null;
}) {
  await ensureVisitsTable();
  const sql = visitsSql();
  await sql`
    INSERT INTO visits (
      id, occurred_at, path, country, city, latitude, longitude, device, client, source,
      utm_source, utm_medium, utm_campaign, visitor_id, duration_sec,
      article_title, article_category, article_slug
    ) VALUES (
      ${visit.id}, ${visit.occurredAt}, ${visit.path}, ${visit.country}, ${visit.city},
      ${visit.latitude}, ${visit.longitude}, ${visit.device}, ${visit.client}, ${visit.source},
      ${visit.utmSource}, ${visit.utmMedium}, ${visit.utmCampaign}, ${visit.visitorId}, ${null},
      ${visit.articleTitle}, ${visit.articleCategory}, ${visit.articleSlug}
    )
  `;
}

export async function updateVisitDuration(id: string, durationSec: number) {
  await ensureVisitsTable();
  const sql = visitsSql();
  const rows = await sql`
    UPDATE visits SET duration_sec = ${durationSec}
    WHERE id = ${id}
    RETURNING id
  `;
  return rows.length > 0;
}

export async function countVisits() {
  await ensureVisitsTable();
  const sql = visitsSql();
  const rows = await sql`SELECT count(*)::int AS n FROM visits`;
  const value = rows[0]?.n;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export async function countVisitsBefore(date: Date) {
  await ensureVisitsTable();
  const rows = await visitsSql()`SELECT count(*)::int AS n FROM visits WHERE occurred_at < ${date.toISOString()}`;
  return Number(rows[0]?.n ?? 0);
}

export async function listVisits(from: Date, to: Date, limit: number) {
  await ensureVisitsTable();
  const sql = visitsSql();
  const rows = (await sql`
    SELECT
      id, occurred_at, path, country, city, latitude, longitude, device, client, source,
      visitor_id, duration_sec, article_title, article_category, article_slug
    FROM visits
    WHERE occurred_at >= ${from.toISOString()} AND occurred_at < ${to.toISOString()}
    ORDER BY occurred_at DESC
    LIMIT ${limit}
  `) as VisitSqlRow[];
  return rows.map((row) => ({ ...toVisitRow(row), id: row.id }));
}

export async function countOnlineVisitors(since: Date) {
  await ensureVisitsTable();
  const sql = visitsSql();
  const rows = await sql`
    SELECT count(DISTINCT visitor_id)::int AS n
    FROM visits
    WHERE occurred_at >= ${since.toISOString()}
  `;
  const value = rows[0]?.n;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export async function listRecentVisits(limit: number) {
  await ensureVisitsTable();
  const sql = visitsSql();
  const rows = (await sql`
    SELECT
      id, occurred_at, path, country, city, latitude, longitude, device, client, source,
      visitor_id, duration_sec, article_title, article_category, article_slug
    FROM visits
    ORDER BY occurred_at DESC
    LIMIT ${limit}
  `) as VisitSqlRow[];
  return rows.map((row) => ({ ...toVisitRow(row), id: row.id }));
}
