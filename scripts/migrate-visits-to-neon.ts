import { neon } from "@neondatabase/serverless";
import { createClient } from "@sanity/client";

type SanityVisit = {
  _id: string;
  occurredAt?: string | null;
  path?: string | null;
  country?: string | null;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  device?: string | null;
  client?: string | null;
  source?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  visitorId?: string | null;
  durationSec?: number | null;
  articleTitle?: string | null;
  articleCategory?: string | null;
  articleSlug?: string | null;
};

function databaseUrl() {
  const raw = process.env.DATABASE_URL?.trim() ?? "";
  return raw.replace(/^["']|["']$/g, "");
}

const url = databaseUrl();
if (!url) throw new Error("DATABASE_URL est absent.");

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;
const token = process.env.SANITY_API_WRITE_TOKEN;
if (!projectId || !dataset || !token) throw new Error("Les variables Sanity sont incomplètes.");

const sql = neon(url);
const sanity = createClient({
  projectId,
  dataset,
  apiVersion: "2025-01-01",
  useCdn: false,
  token,
  perspective: "raw",
});

async function main() {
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

async function loadSanityVisits() {
  const visits: SanityVisit[] = [];
  let last = "";
  for (;;) {
    const batch = await sanity.fetch<SanityVisit[]>(
      `*[_type == "visit" && _id > $last] | order(_id asc)[0...200]{
        _id, occurredAt, path, country, city, latitude, longitude, device, client, source,
        utmSource, utmMedium, utmCampaign, visitorId, durationSec, articleTitle, articleCategory, articleSlug
      }`,
      { last },
    );
    if (!batch.length) break;
    visits.push(...batch);
    last = batch[batch.length - 1]._id;
  }
  return visits;
}

const visits = await loadSanityVisits();
const usable = visits.filter((visit) => visit._id && visit.occurredAt && visit.path && visit.visitorId);
let copied = 0;
for (let index = 0; index < usable.length; index += 50) {
  const chunk = usable.slice(index, index + 50);
  await sql.transaction(
    chunk.map(
      (visit) => sql`
        INSERT INTO visits (
          id, occurred_at, path, country, city, latitude, longitude, device, client, source,
          utm_source, utm_medium, utm_campaign, visitor_id, duration_sec,
          article_title, article_category, article_slug
        ) VALUES (
          ${visit._id}, ${visit.occurredAt}, ${visit.path}, ${visit.country ?? null}, ${visit.city ?? null},
          ${visit.latitude ?? null}, ${visit.longitude ?? null}, ${visit.device ?? null}, ${visit.client ?? null},
          ${visit.source ?? null}, ${visit.utmSource ?? null}, ${visit.utmMedium ?? null}, ${visit.utmCampaign ?? null},
          ${visit.visitorId}, ${visit.durationSec ?? null}, ${visit.articleTitle ?? null}, ${visit.articleCategory ?? null},
          ${visit.articleSlug ?? null}
        )
        ON CONFLICT (id) DO NOTHING
      `,
    ),
  );
  copied += chunk.length;
}

let deleted = 0;
for (;;) {
  const ids = await sanity.fetch<string[]>(`*[_type == "visit"][0...100]._id`);
  if (!ids.length) break;
  const tx = sanity.transaction();
  for (const id of ids) tx.delete(id);
  await tx.commit({ visibility: "sync" });
  deleted += ids.length;
}

const remaining = await sanity.fetch<number>(`count(*[_type == "visit"])`);
const stored = await sql`SELECT count(*)::int AS n FROM visits`;

console.log(
  JSON.stringify(
    {
      sanityVisitsFound: visits.length,
      copied,
      deleted,
      sanityVisitsRemaining: remaining,
      neonVisits: stored[0]?.n ?? 0,
    },
    null,
    2,
  ),
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Migration des visites impossible.");
  process.exitCode = 1;
});
