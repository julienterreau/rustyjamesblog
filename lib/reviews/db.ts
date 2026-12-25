import "server-only";
import { visitsSql } from "@/lib/visits/db";
import { REACTIONS, type ReactionMap } from "@/lib/reviews/types";

/** Plafonds par connexion et par jour : l'empreinte réseau change chaque jour. */
const POSTS_PER_DAY = 20;
const REACTIONS_PER_DAY = 200;

let ready: Promise<void> | null = null;

function ensureReviewTables() {
  ready ??= (async () => {
    const sql = visitsSql();
    await sql`
      CREATE TABLE IF NOT EXISTS review_posts (
        review_id text PRIMARY KEY,
        network_hash text,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS review_posts_network_idx ON review_posts (network_hash)`;
    await sql`
      CREATE TABLE IF NOT EXISTS review_reactions (
        review_id text NOT NULL,
        emoji text NOT NULL,
        voter_id text NOT NULL,
        network_hash text,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (review_id, emoji, voter_id)
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS review_reactions_network_idx ON review_reactions (network_hash)`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Faux si cette connexion a déjà trop publié aujourd'hui. */
export async function reservePost(reviewId: string, networkHash: string | null) {
  await ensureReviewTables();
  const rows = await visitsSql()`
    INSERT INTO review_posts (review_id, network_hash)
    SELECT ${reviewId}::text, ${networkHash}::text
    WHERE (SELECT count(*) FROM review_posts WHERE network_hash = ${networkHash}::text) < ${POSTS_PER_DAY}
    RETURNING review_id
  `;
  return rows.length > 0;
}

export async function listReactions(voterId: string | null): Promise<ReactionMap> {
  await ensureReviewTables();
  const rows = await visitsSql()`
    SELECT review_id, emoji, count(*)::int AS n, coalesce(bool_or(voter_id = ${voterId}::text), false) AS mine
    FROM review_reactions
    GROUP BY review_id, emoji
  `;
  const map: ReactionMap = {};
  for (const row of rows) {
    (map[String(row.review_id)] ??= []).push({ emoji: String(row.emoji), count: Number(row.n), mine: row.mine === true });
  }
  const order = (emoji: string) => (REACTIONS as readonly string[]).indexOf(emoji);
  for (const list of Object.values(map)) list.sort((left, right) => order(left.emoji) - order(right.emoji));
  return map;
}

export async function setReaction(input: {
  reviewId: string;
  emoji: string;
  voterId: string;
  networkHash: string | null;
  active: boolean;
}) {
  await ensureReviewTables();
  const sql = visitsSql();
  if (!input.active) {
    await sql`
      DELETE FROM review_reactions
      WHERE review_id = ${input.reviewId} AND emoji = ${input.emoji} AND voter_id = ${input.voterId}
    `;
    return;
  }
  await sql`
    INSERT INTO review_reactions (review_id, emoji, voter_id, network_hash)
    SELECT ${input.reviewId}::text, ${input.emoji}::text, ${input.voterId}::text, ${input.networkHash}::text
    WHERE (
      SELECT count(*) FROM review_reactions WHERE network_hash = ${input.networkHash}::text
    ) < ${REACTIONS_PER_DAY}
    ON CONFLICT DO NOTHING
  `;
}
