"use server";

import { reservePost } from "@/lib/reviews/db";
import { hasReview, listReviews } from "@/lib/reviews/list";
import { MESSAGE_MAX, NAME_MAX, type ReviewFormState } from "@/lib/reviews/types";
import { clientIp, isBot, visitorHash } from "@/lib/visits/classify";
import { writeClient } from "@/sanity/lib/write-client";
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { randomUUID } from "node:crypto";

function field(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
}

export async function publishReview(formData: FormData): Promise<ReviewFormState> {
  // Champ piège, invisible pour un lecteur : on répond « ok » au robot sans rien publier.
  if (field(formData, "company")) return { ok: true };

  const authorName = field(formData, "authorName").replace(/\s+/g, " ");
  const message = field(formData, "message").replace(/\n{3,}/g, "\n\n");
  const parentId = field(formData, "parentId");

  if (!authorName) return { error: "Indiquez votre prénom." };
  if (authorName.length > NAME_MAX) return { error: `Le prénom est limité à ${NAME_MAX} caractères.` };
  if (message.length < 2) return { error: "Écrivez votre message." };
  if (message.length > MESSAGE_MAX) return { error: `Le message est limité à ${MESSAGE_MAX} caractères.` };
  if ((message.match(/https?:\/\/|www\./gi) ?? []).length > 2) return { error: "Le message contient trop de liens." };

  try {
    const incoming = await headers();
    if (isBot(incoming.get("user-agent") ?? "")) return { error: "Publication refusée." };
    if (parentId && !hasReview((await listReviews()).reviews, parentId)) {
      return { error: "Cet avis n’est plus en ligne." };
    }

    const id = `review-${randomUUID()}`;
    const ip = clientIp(incoming);
    if (!(await reservePost(id, ip ? visitorHash(ip, "avis") : null))) {
      return { error: "Trop de messages envoyés aujourd’hui. Réessayez demain." };
    }

    await writeClient.create({
      _id: id,
      _type: "review",
      authorName,
      message,
      hidden: false,
      ...(parentId ? { parent: { _type: "reference", _ref: parentId, _weak: true } } : {}),
    });
    updateTag("reviews");
    return { ok: true };
  } catch {
    console.error("Avis non enregistré.");
    return { error: "La publication est indisponible pour le moment. Votre texte est conservé." };
  }
}
