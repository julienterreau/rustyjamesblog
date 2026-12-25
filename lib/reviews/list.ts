import "server-only";
import { formatDate } from "@/lib/articles";
import type { Review } from "@/lib/reviews/types";
import { apiClient } from "@/sanity/lib/client";
import { cacheLife, cacheTag } from "next/cache";

type Row = { id: string; author?: string | null; message?: string | null; parent?: string | null; createdAt: string };

/** Cache court : un avis masqué ou supprimé dans le Studio disparaît vite, même sans webhook. */
export async function listReviews(): Promise<{ reviews: Review[]; total: number }> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 600 });
  cacheTag("reviews");
  const rows = await apiClient.fetch<Row[]>(
    `*[_type == "review" && hidden != true] | order(_createdAt asc){
      "id": _id, "author": authorName, message, "parent": parent._ref, "createdAt": _createdAt
    }`,
  );

  const nodes = new Map<string, Review>();
  for (const row of rows) {
    if (!row.message?.trim()) continue;
    nodes.set(row.id, {
      id: row.id,
      author: row.author?.trim() || "Anonyme",
      message: row.message.trim(),
      date: formatDate(row.createdAt) ?? "",
      replies: [],
    });
  }

  // Une réponse dont l'avis d'origine est masqué ou supprimé n'est rattachée à rien : elle disparaît avec lui.
  const reviews: Review[] = [];
  for (const row of rows) {
    const node = nodes.get(row.id);
    if (!node) continue;
    if (row.parent) nodes.get(row.parent)?.replies.push(node);
    else reviews.push(node);
  }
  return { reviews: reviews.reverse(), total: reviews.length };
}

export function hasReview(reviews: Review[], id: string): boolean {
  return reviews.some((review) => review.id === id || hasReview(review.replies, id));
}
