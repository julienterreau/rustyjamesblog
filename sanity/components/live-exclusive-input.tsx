"use client";

import { useCallback, useState } from "react";
import { PatchEvent, useClient, useFormValue, type BooleanInputProps, type FormPatch } from "sanity";

/**
 * Un seul article peut être « live » à la fois :
 * activer ce toggle désactive le live sur tous les autres articles.
 */
export function LiveExclusiveInput(props: BooleanInputProps) {
  const client = useClient({ apiVersion: "2025-01-01" });
  const documentId = useFormValue(["_id"]) as string | undefined;
  const [busy, setBusy] = useState(false);
  const { onChange, value, readOnly } = props;

  const clearOthers = useCallback(
    async (rawId: string) => {
      const id = rawId.replace(/^drafts\./, "");
      const others = await client.fetch<string[]>(
        `*[_type == "article" && live == true && !(_id in [$id, $draft])]._id`,
        { id, draft: `drafts.${id}` },
      );
      if (!others.length) return;
      const tx = client.transaction();
      for (const other of others) tx.patch(other, (patch) => patch.set({ live: false }));
      await tx.commit({ visibility: "async" });
    },
    [client],
  );

  const handleChange = useCallback(
    (patch: FormPatch | PatchEvent | FormPatch[]) => {
      if (readOnly || busy) return;
      const event = patch instanceof PatchEvent ? patch : PatchEvent.from(patch);
      const setsTrue = event.patches.some((item) => item.type === "set" && item.value === true);
      if (!setsTrue || !documentId) {
        onChange(event);
        return;
      }
      setBusy(true);
      void clearOthers(documentId)
        .catch(() => undefined)
        .finally(() => {
          onChange(event);
          setBusy(false);
        });
    },
    [busy, clearOthers, documentId, onChange, readOnly],
  );

  return (
    <div>
      {props.renderDefault({ ...props, onChange: handleChange, readOnly: readOnly || busy })}
      {busy ? <p style={{ marginTop: 8, opacity: 0.7 }}>Désactivation du live sur les autres articles…</p> : null}
      {value ? (
        <p style={{ marginTop: 8, opacity: 0.75 }}>
          Un seul article peut être en live. Activer ce toggle désactive automatiquement le précédent.
        </p>
      ) : null}
    </div>
  );
}
