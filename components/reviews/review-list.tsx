"use client";

import { ReviewForm } from "@/components/reviews/review-form";
import { REACTIONS, type Reaction, type ReactionMap, type Review } from "@/lib/reviews/types";
import { useEffect, useState } from "react";

type SendReaction = (id: string, emoji: string, active: boolean) => Promise<boolean>;

export function ReviewList({ reviews }: { reviews: Review[] }) {
  const [reactions, setReactions] = useState<ReactionMap>({});

  useEffect(() => {
    let stopped = false;
    fetch("/api/avis")
      .then((response) => (response.ok ? response.json() : null))
      .then((next: ReactionMap | null) => {
        if (!stopped && next) setReactions(next);
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
    };
  }, []);

  const react: SendReaction = async (id, emoji, active) => {
    try {
      const response = await fetch("/api/avis", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, emoji, active }),
      });
      if (!response.ok) return false;
      setReactions((await response.json()) as ReactionMap);
      return true;
    } catch {
      return false;
    }
  };

  return (
    <ul className="avis-list">
      {reviews.map((review) => (
        <Item key={review.id} review={review} reactions={reactions} react={react} />
      ))}
    </ul>
  );
}

function Item({ review, reactions, react }: { review: Review; reactions: ReactionMap; react: SendReaction }) {
  const [picker, setPicker] = useState(false);
  const [replying, setReplying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const list: Reaction[] = reactions[review.id] ?? [];

  async function toggle(emoji: string) {
    if (busy) return;
    setBusy(true);
    setPicker(false);
    const mine = list.some((item) => item.emoji === emoji && item.mine);
    setFailed(!(await react(review.id, emoji, !mine)));
    setBusy(false);
  }

  return (
    <li>
      <article className="avis-card" id={review.id}>
        <header>
          <span className="avis-initial" aria-hidden="true">
            {[...review.author][0]?.toLocaleUpperCase("fr-FR")}
          </span>
          <div>
            <p className="avis-author notranslate" translate="no">
              {review.author}
            </p>
            <p className="avis-date">{review.date}</p>
          </div>
        </header>
        <p className="avis-message">{review.message}</p>
        <div className="avis-actions notranslate" translate="no">
          {list.map((item) => (
            <button
              key={item.emoji}
              type="button"
              className="avis-reaction"
              aria-pressed={item.mine}
              aria-label={`${item.emoji} ${item.count}`}
              disabled={busy}
              onClick={() => void toggle(item.emoji)}
            >
              <span>{item.emoji}</span>
              <span>{item.count}</span>
            </button>
          ))}
          <button
            type="button"
            className="avis-plus"
            aria-label="Choisir un émoji"
            aria-expanded={picker}
            onClick={() => setPicker((value) => !value)}
          >
            +
          </button>
          <button
            type="button"
            className="avis-reply"
            aria-expanded={replying}
            onClick={() => setReplying((value) => !value)}
          >
            {replying ? "Annuler" : "Répondre"}
          </button>
          {picker ? (
            <div className="avis-picker" role="group" aria-label="Réactions">
              {REACTIONS.map((emoji) => (
                <button key={emoji} type="button" aria-label={`Réagir avec ${emoji}`} onClick={() => void toggle(emoji)}>
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {failed ? (
          <p className="avis-failed" role="alert">
            Votre réaction n’a pas été enregistrée. Réessayez.
          </p>
        ) : null}
        {replying ? <ReviewForm parentId={review.id} onDone={() => setReplying(false)} /> : null}
      </article>
      {review.replies.length ? (
        <ul className="avis-replies">
          {review.replies.map((reply) => (
            <Item key={reply.id} review={reply} reactions={reactions} react={react} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
