# Kanlibre

Lightweight Tauri shell for the local Kanlibre stack.

It opens the already-running local web app at `http://localhost:3000`. It does not bundle Postgres, MinIO, the API, or the web app.

## Run

1. Start dependencies:
   - Postgres on `localhost:5432`
   - MinIO on `localhost:9000`
   - API on `localhost:4000`
   - Web on `localhost:3000`
2. From the repo root:

```bash
pnpm --filter @kan/desktop dev
```

The wrapper first checks those endpoints, then opens the Tauri window.

## Production packaging

`cargo tauri build` packages the shell, but the resulting app still requires the local backend services. A one-file distributable with embedded Postgres/API/MinIO is a separate packaging task.
