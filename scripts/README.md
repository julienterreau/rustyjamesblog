# Scripts

La migration vers Sanity a été appliquée. Le contenu éditorial reste dans Sanity.
Les visites sont stockées dans Neon (`DATABASE_URL`).

```bash
npm run migrate:dry
```

`npm run migrate:dry` relit la dernière sauvegarde locale et réécrit `migration-report.md`. Il ne parle pas à Sanity.

`npm run migrate -- --apply` renvoie les documents déjà migrés avec `createOrReplace`. Il n'uploade pas les images.

```bash
npm run visits:migrate
```

`npm run visits:migrate` copie les documents Sanity `visit` vers Neon, puis les supprime de Sanity.
