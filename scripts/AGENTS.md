# Scripts

Start and stop the app in Docker. Run from anywhere; they cd to the repo root.

- `start.sh` / `stop.sh` — Mac and Linux
- `start.bat` / `stop.bat` — Windows

`start` builds the image (`pm-app`), then runs it detached on port 8000 with the root
`.env` passed through (for `OPENROUTER_API_KEY`) and the SQLite database on a named
volume (`pm-data`) so data survives restarts. `stop` removes the container; the data
volume is kept.
