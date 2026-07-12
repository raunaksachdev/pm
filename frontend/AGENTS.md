# Frontend

Next.js 16 / React 19 app. Currently a self-contained frontend demo — board state lives only in
React state (`KanbanBoard.tsx`), seeded from `initialData` in `src/lib/kanban.ts`. There is no
backend call yet; that lands per `docs/PLAN.md` Part 7.

## State shape

`BoardData = { columns: Column[], cards: Record<string, Card> }` — columns hold ordered arrays of
card IDs, cards are looked up by ID. All board-mutation logic (drag/move semantics) is pure
functions in `src/lib/kanban.ts` (`moveCard`, `createId`), unit-tested in `kanban.test.ts`. Put new
board-mutation logic there rather than inline in components, so it stays independently testable.

## Component tree

`KanbanBoard` (owns all state via `useState`, wires up `@dnd-kit`'s `DndContext`/sensors/drag
overlay) → `KanbanColumn` (column chrome, rename input, `NewCardForm`) → `KanbanCard` (drag handle
+ delete button) → `KanbanCardPreview` (lightweight render used only inside `DragOverlay` during an
active drag).

There is no global state manager (no context/store) — `KanbanBoard` is intentionally the single
owner of board state, matching the "one board per user" MVP scope.

### Drag and drop

`KanbanCard` exposes an explicit drag handle (the `⠿` button, `data-testid="card-handle-<id>"`) —
`useSortable`'s `attributes`/`listeners` are scoped to that handle only, not the whole card. This is
deliberate: spreading them over the whole `<article>` previously meant the card was itself a
focusable/interactive element wrapping the real "Remove" button (a nested-interactive a11y issue),
and any pointer-down anywhere on the card — including the delete button — was captured by the
sortable pointer sensor. Keep new interactive elements inside a card (e.g. an edit button) outside
the handle's listener region, following the same pattern.

## Styling

Tailwind v4 (`@import "tailwindcss"` in `globals.css`). The brand palette is defined as CSS custom
properties in `globals.css` (`--accent-yellow`, `--primary-blue`, `--secondary-purple`,
`--navy-dark`, `--gray-text`, plus `--surface`/`--stroke`/`--shadow`) — reuse these vars rather than
hardcoding hex values.

## Testing

- Unit/component tests (Vitest + Testing Library) live beside source as `*.test.ts(x)`.
- E2E tests (Playwright) live in `tests/`, drive the app through `data-testid` attributes
  (`column-<id>`, `card-<id>`, `card-handle-<id>`), and auto-start `npm run dev` if not already
  running (see `playwright.config.ts`).
- `npm run test:all` runs both; see root `CLAUDE.md` for individual commands.

## Path alias

`@/*` maps to `frontend/src/*` (see `tsconfig.json`).
