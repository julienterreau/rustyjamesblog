"use client";

import { useCallback, useState } from "react";
import {
  PatchEvent,
  useClient,
  useFormValue,
  type ArrayOfPrimitivesInputProps,
  type FormPatch,
} from "sanity";

function hasPin(value: unknown) {
  return Array.isArray(value) && value.includes("pinned");
}

/**
 * Un seul article peut être « Épinglé » à la fois :
 * cocher ce drapeau le retire de tous les autres articles.
 */
export function FlagsInput(props: ArrayOfPrimitivesInputProps) {
  const client = useClient({ apiVersion: "2025-01-01" });
  const documentId = useFormValue(["_id"]) as string | undefined;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { onChange, value, readOnly } = props;
  const pinned = hasPin(value);

  const clearOthers = useCallback(
    async (rawId: string) => {
      const id = rawId.replace(/^drafts\./, "");
      const others = await client.fetch<{ _id: string; flags: string[] }[]>(
        `*[_type == "article" && "pinned" in flags && !(_id in [$id, $draft])]{_id, flags}`,
        { id, draft: `drafts.${id}` },
      );
      if (!others.length) return;
      const tx = client.transaction();
      for (const other of others) {
        const flags = other.flags.filter((flag) => flag !== "pinned");
        tx.patch(other._id, (patch) => (flags.length ? patch.set({ flags }) : patch.unset(["flags"])));
      }
      await tx.commit({ visibility: "async" });
    },
    [client],
  );

  const handleChange = useCallback(
    (patch: FormPatch | PatchEvent | FormPatch[]) => {
      if (readOnly || busy) return;
      const event = patch instanceof PatchEvent ? patch : PatchEvent.from(patch);
      const pins = !pinned && event.patches.some((item) => item.type === "set" && hasPin(item.value));
      setFailed(false);
      if (!pins || !documentId) {
        onChange(event);
        return;
      }
      setBusy(true);
      clearOthers(documentId)
        .then(() => onChange(event))
        .catch(() => setFailed(true))
        .finally(() => setBusy(false));
    },
    [busy, clearOthers, documentId, onChange, pinned, readOnly],
  );

  return (
    <div>
      {props.renderDefault({ ...props, onChange: handleChange, readOnly: readOnly || busy })}
      {busy ? <p style={{ marginTop: 8, opacity: 0.7 }}>Retrait de l’épingle sur les autres articles…</p> : null}
      {failed ? (
        <p role="alert" style={{ marginTop: 8 }}>
          L’épingle n’a pas pu être retirée des autres articles. Réessayez.
        </p>
      ) : null}
      {pinned ? (
        <p style={{ marginTop: 8, opacity: 0.75 }}>
          Publiez l’article pour le placer tout en haut. S’il n’y apparaît pas (ancienne épingle), décochez puis
          recochez Épinglé.
        </p>
      ) : null}
    </div>
  );
}
