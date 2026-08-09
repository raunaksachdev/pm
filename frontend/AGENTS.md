# Frontend

Next.js 16 / React 19 app. In production it is statically exported (`npm run build:static`)
and served by the FastAPI backend at `/`; in dev mode `next dev` proxies `/api/*` to the
backend on :8000 via rewrites (`next.config.ts`), so run the backend alongside it.

## State and data flow

`BoardData = { columns: Column[], cards: Record<string, Card> }` — columns hold ordered
arrays of card IDs, cards are looked up by ID. The shape matches the backend's Pydantic
models and the stored JSON exactly. Pure board-mutation logic (drag/move semantics) lives
in `src/lib/kanban.ts` (`moveCard`, `createId`), unit-tested in `kanban.test.ts`; put new
mutation logic there, not inline in components. The board itself always comes from the
API; the shared board fixture used by unit tests is `sampleBoard` in `src/test/board.ts`.

All HTTP calls go through `src/lib/api.ts` (login/logout/me, board get/save, chat).

## Component tree

- `Workspace` (in `page.tsx`) is the stateful root: checks the session (`/api/me`), shows
  `LoginForm` or the board, owns the `BoardData` state, persists every board change via
  `PUT /api/board`, and applies AI-driven board updates from the chat.
- `KanbanBoard` is controlled: takes `board` + `onBoardChange` (plus `username`/`onLogout`
  for the header) and wires up `@dnd-kit` (`DndContext id="kanban-board"` — the stable id
  avoids SSR hydration mismatches).
- `KanbanColumn` (rename input, `NewCardForm`) → `KanbanCard` (drag handle + delete).
  `KanbanCardPreview` is the lightweight `DragOverlay` render.
- `ChatSidebar` is a fixed right panel with a floating toggle; it sends
  `{message, history}` to `POST /api/chat` and calls `onBoardUpdate` when the AI returns a
  board, which refreshes the Kanban automatically. AI failures render as a chat bubble.

### Drag and drop

`KanbanCard` scopes `useSortable`'s `attributes`/`listeners` to the explicit drag handle
(`data-testid="card-handle-<id>"`), not the whole card — keeping the Remove button outside
the draggable region (a11y + pointer-conflict). Follow the same pattern for any new
interactive elements inside a card.

## Styling

Tailwind v4. Brand palette is CSS custom properties in `globals.css` (`--accent-yellow`,
`--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, `--surface`,
`--stroke`, `--shadow`) — reuse the vars, do not hardcode hex values.

## Testing

- Unit tests (Vitest + Testing Library) beside source as `*.test.ts(x)`; network calls are
  stubbed with `vi.stubGlobal("fetch", ...)`.
- E2E (Playwright) in `tests/`; `playwright.config.ts` starts BOTH servers: the backend
  (uvicorn on :8000 with a temp database) and `next dev` on :3000. Tests drive the app via
  `data-testid` attributes (`column-<id>`, `card-<id>`, `card-handle-<id>`, `chat-*`) and
  sign in through the real login flow.

Path alias `@/*` maps to `frontend/src/*`.
