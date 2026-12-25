"use client";

import { useEffect, useState } from "react";

type Likes = { count: number; liked: boolean };

function isLikes(value: unknown): value is Likes {
  const likes = value as Likes | null;
  return typeof likes?.count === "number" && typeof likes.liked === "boolean";
}

async function request(init?: RequestInit) {
  const response = await fetch("/api/likes", init);
  const payload: unknown = response.ok ? await response.json() : null;
  if (!isLikes(payload)) throw new Error("Likes indisponibles.");
  return payload;
}

export function LikeCard() {
  const [likes, setLikes] = useState<Likes | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    request()
      .then((next) => {
        if (!stopped) setLikes(next);
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
    };
  }, []);

  async function toggle() {
    if (busy) return;
    const previous = likes;
    const liked = !previous?.liked;
    setBusy(true);
    setFailed(false);
    if (previous) setLikes({ liked, count: Math.max(0, previous.count + (liked ? 1 : -1)) });
    try {
      setLikes(
        await request({
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ liked }),
        }),
      );
    } catch {
      setLikes(previous);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const liked = likes?.liked ?? false;

  return (
    <aside className="readers-count like-card notranslate" translate="no" aria-label="J’aime le site et la carte">
      <div>
        <p className="readers-label">J’aime</p>
        <p className="readers-total" aria-live="polite">
          {likes ? likes.count.toLocaleString("fr-FR") : "—"}
        </p>
        <p className="readers-where" role={failed ? "alert" : undefined}>
          {failed ? "Votre like n’a pas été enregistré. Réessayez." : liked ? "Merci pour votre encouragement !" : "Le nouveau site et notre carte vous plaisent ? Cliquez sur ❤️ pour nous encourager !"}
        </p>
      </div>
      <button type="button" className="like-btn" aria-pressed={liked} onClick={() => void toggle()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20.5 4.3 12.9a4.9 4.9 0 0 1 6.9-6.9l.8.8.8-.8a4.9 4.9 0 0 1 6.9 6.9L12 20.5Z" />
        </svg>
        J’aime
      </button>
    </aside>
  );
}
