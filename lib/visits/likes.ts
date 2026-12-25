import "server-only";
import { visitsSql } from "@/lib/visits/db";

/** Likes acceptés par jour depuis une même connexion (foyer, entreprise, réseau mobile). */
const DAILY_LIMIT = 30;

let ready: Promise<void> | null = null;

function ensureLikesTable() {
  ready ??= (async () => {
    const sql = visitsSql();
    await sql`
      CREATE TABLE IF NOT EXISTS likes (
        id text PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now(),
        network_hash text
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS likes_network_idx ON likes (network_hash)`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

export async function readLikes(id: string | null) {
  await ensureLikesTable();
  const rows = await visitsSql()`
    SELECT count(*)::int AS n, coalesce(bool_or(id = ${id}::text), false) AS liked FROM likes
  `;
  return { count: Number(rows[0]?.n ?? 0), liked: rows[0]?.liked === true };
}

/** `networkHash` change chaque jour : il limite les abus sans permettre de suivre un lecteur. */
export async function addLike(id: string, networkHash: string | null) {
  await ensureLikesTable();
  await visitsSql()`
    INSERT INTO likes (id, network_hash)
    SELECT ${id}::text, ${networkHash}::text
    WHERE (SELECT count(*) FROM likes WHERE network_hash = ${networkHash}::text) < ${DAILY_LIMIT}
    ON CONFLICT (id) DO NOTHING
  `;
}

export async function removeLike(id: string) {
  await ensureLikesTable();
  await visitsSql()`DELETE FROM likes WHERE id = ${id}`;
}
