# Dstask Web

The active app lives in [`web/`](web/). It is a SvelteKit application for the hosted workspace.

## Local development

```sh
pnpm install
pnpm --filter dstask-web dev
```

You can also run `pnpm install` and `pnpm dev` from `web/`. Set `DATABASE_URL` in `web/.env` to enable server database access and migrations. See [the web app README](web/README.md) and [database notes](web/src/lib/server/db/README.md).
