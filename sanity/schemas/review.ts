import { defineField, defineType } from "sanity";

export const review = defineType({
  name: "review",
  title: "Avis",
  type: "document",
  fields: [
    defineField({
      name: "hidden",
      title: "Masquer sur le site",
      type: "boolean",
      initialValue: false,
      description: "Retire l’avis du site, avec ses réponses, sans le supprimer. Cliquez ensuite sur Publier.",
    }),
    defineField({
      name: "authorName",
      title: "Prénom",
      type: "string",
      validation: (rule) => rule.required().max(60),
    }),
    defineField({
      name: "message",
      title: "Message",
      type: "text",
      rows: 8,
      validation: (rule) => rule.required().max(2000),
    }),
    defineField({
      name: "parent",
      title: "En réponse à",
      type: "reference",
      to: [{ type: "review" }],
      weak: true,
      readOnly: true,
      hidden: ({ value }) => !value,
    }),
  ],
  orderings: [{ title: "Plus récents", name: "createdDesc", by: [{ field: "_createdAt", direction: "desc" }] }],
  preview: {
    select: { author: "authorName", message: "message", hidden: "hidden", parent: "parent._ref" },
    prepare({ author, message, hidden, parent }) {
      return {
        title: `${hidden ? "[Masqué] " : ""}${parent ? "↳ " : ""}${author || "Sans nom"}`,
        subtitle: message,
      };
    },
  },
});
