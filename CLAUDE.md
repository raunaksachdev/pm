# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

A Project Management MVP web app: sign-in-gated Kanban board with an AI chat sidebar that can create/edit/move cards. See `AGENTS.md` at the repo root for full business requirements and technical decisions, and `docs/PLAN.md` for the phased build plan and current progress checklist — read `docs/PLAN.md` before starting work to see which part is in flight.

**Current state**: only `frontend/` has real code, and it's a frontend-only demo with in-memory/local state (no backend calls yet). `backend/` and `scripts/` are empty placeholders. Per the plan, backend (FastAPI + SQLite + Docker), auth, persistence, and OpenRouter AI integration are not yet built.

Planned technical decisions (from `AGENTS.md`, apply once those parts are built):
- Backend: Python FastAPI, serves the built Next.js static site at `/`, packaged with `uv`
- Storage: SQLite, DB auto-created if missing
- AI: OpenRouter, model `openai/gpt-oss-120b`, key via `OPENROUTER_API_KEY` in root `.env`
- Deployment: everything in a single Docker container, run locally, with start/stop scripts per OS in `scripts/`
- Auth for MVP: hardcoded single user (`user`/`password`); DB schema supports multiple users for the future
- Single Kanban board per signed-in user for MVP

## Commands (frontend/)

All current work happens in `frontend/`.

```bash
npm install
npm run dev            # start dev server (localhost:3000)
npm run build           # production build
npm run lint             # eslint

npm run test:unit         # vitest run (unit/component tests)
npm run test:unit:watch    # vitest watch mode
npm run test:e2e          # playwright e2e tests
npm run test:all          # unit then e2e
```

Run a single unit test file: `npx vitest run src/components/KanbanBoard.test.tsx`
Run a single e2e test: `npx playwright test tests/kanban.spec.ts`

Unit tests live beside source as `*.test.ts(x)` under `src/`; Playwright e2e specs live in `frontend/tests/`. Playwright's webServer config auto-starts `npm run dev` against `http://127.0.0.1:3000` if not already running.

## Architecture (frontend/)

- **State shape** (`src/lib/kanban.ts`): the board is normalized as `{ columns: Column[], cards: Record<string, Card> }` — columns hold ordered arrays of card IDs, cards are looked up by ID. All board mutation logic (drag/move semantics between and within columns) is pure functions in this file (`moveCard`, `createId`), unit-tested in `kanban.test.ts`. Keep new board-mutation logic here rather than inline in components, so it stays independently testable.
- **`KanbanBoard.tsx`** is the single stateful component: it owns the `BoardData` state via `useState`, wires up `@dnd-kit` (`DndContext`, sensors, drag overlay), and passes down handlers (`onRename`, `onAddCard`, `onDeleteCard`) to columns/cards. There is no global state management (no context/store) — this is intentionally the one owner of board state, matching the "single board per user" MVP scope.
- **Component tree**: `KanbanBoard` → `KanbanColumn` (renders a column, rename UI, `NewCardForm`) → `KanbanCard`. `KanbanCardPreview` is the lightweight drag-overlay render used by `DragOverlay` during an active drag.
- Data is currently seeded from `initialData` in `kanban.ts` — there is no backend call yet. When backend integration lands (Part 7 of `docs/PLAN.md`), expect this initial-load and mutation-handler logic to move to API calls.
- Styling: Tailwind v4 (`@import "tailwindcss"` in `globals.css`), with the brand palette defined as CSS custom properties in `globals.css` (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`) — reuse these vars rather than hardcoding hex values, matching the "Color Scheme" section in `AGENTS.md`.
- Path alias `@/*` maps to `frontend/src/*` (see `tsconfig.json`).

## Coding standards (from AGENTS.md)

- Use latest/idiomatic versions of libraries as of today.
- Keep it simple — no over-engineering, no unnecessary defensive programming, no speculative features.
- Be concise; no emojis, ever.
- When debugging, find the root cause before attempting a fix — don't guess.
