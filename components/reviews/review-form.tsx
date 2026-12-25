"use client";

import { publishReview } from "@/lib/reviews/publish";
import { MESSAGE_MAX, NAME_MAX, type ReviewFormState } from "@/lib/reviews/types";
import { useState, useTransition, type FormEvent } from "react";

export function ReviewForm({ parentId = "", onDone }: { parentId?: string; onDone?: () => void }) {
  const [state, setState] = useState<ReviewFormState>({});
  const [pending, startTransition] = useTransition();
  const reply = Boolean(parentId);

  // onSubmit plutôt que action : React viderait le texte du lecteur même en cas d'erreur.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setState({});
    startTransition(async () => {
      const result = await publishReview(data).catch(
        (): ReviewFormState => ({ error: "Connexion impossible. Votre texte est conservé, réessayez." }),
      );
      setState(result);
      if (result.ok) {
        form.reset();
        onDone?.();
      }
    });
  }

  return (
    <form className="avis-form notranslate" translate="no" method="post" onSubmit={onSubmit}>
      <input className="avis-trap" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <input type="hidden" name="parentId" value={parentId} />
      <label>
        <span>Prénom</span>
        <input name="authorName" required maxLength={NAME_MAX} placeholder="Votre prénom" autoComplete="given-name" />
      </label>
      <label>
        <span>Message</span>
        <textarea
          name="message"
          required
          minLength={2}
          maxLength={MESSAGE_MAX}
          rows={reply ? 3 : 5}
          placeholder={reply ? "Votre réponse" : "Votre avis"}
        />
      </label>
      <div className="avis-form-end">
        <button type="submit" className="avis-submit" disabled={pending}>
          {pending ? "Envoi…" : reply ? "Publier" : "Publier mon avis"}
        </button>
        <p role="status" className={state.error ? "is-error" : undefined}>
          {state.error ?? (state.ok ? "Merci, votre avis est en ligne." : "")}
        </p>
      </div>
    </form>
  );
}
