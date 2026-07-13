# Kanban Studio

## Run (dev)

Requires the backend on :8000 (`cd ../backend && uv run uvicorn app.main:app`), then:

```bash
npm install
npm run dev
```

Sign in with user / password.

## Tests

```bash
npm run test:unit
npm run test:e2e
```

## Static build (served by the backend)

```bash
npm run build:static   # output in out/
```
