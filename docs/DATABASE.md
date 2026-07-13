# Database

SQLite, stored at `backend/data/pm.db` by default (override with the `PM_DATABASE` env var;
the Docker image sets it to `/app/data/pm.db` on the `pm-data` volume). The file and its
tables are created automatically on server startup if missing, seeded with the default
user and a starter board.

## Schema

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL      -- sha256 of the password
);

CREATE TABLE boards (
    user_id INTEGER PRIMARY KEY REFERENCES users(id),
    data TEXT NOT NULL               -- the whole board as a JSON document
);
```

## Approach

The board is stored as a single JSON document per user rather than normalized
columns/cards tables. Rationale:

- The MVP always reads and writes the whole board at once (the UI and the AI both operate
  on the full board state), so a document model matches the access pattern exactly.
- It keeps writes atomic: one UPDATE replaces the board, no multi-table transactions.
- The JSON shape is identical to the frontend's `BoardData` type and the AI's Structured
  Outputs schema, so there is no mapping layer.

`boards.user_id` is the primary key, which enforces the MVP rule of exactly one board per
user while the separate `users` table keeps the door open for multiple users later.

## Board JSON shape

```json
{
  "columns": [
    { "id": "col-backlog", "title": "Backlog", "cardIds": ["card-1"] }
  ],
  "cards": {
    "card-1": { "id": "card-1", "title": "...", "details": "..." }
  }
}
```

Columns are ordered; each column holds an ordered list of card ids; `cards` maps id to
card. Validated by the Pydantic `BoardData` model on every write (`PUT /api/board` and
AI-driven updates).

## Authentication note

The MVP has a single seeded user (`user` / `password`). Passwords are stored as sha256
hashes. Sessions are held in memory in the backend process (a restart signs everyone out),
which is acceptable for a local single-container MVP.
