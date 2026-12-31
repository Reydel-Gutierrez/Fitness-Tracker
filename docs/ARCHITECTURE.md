# Architecture

Single-process web app.

```
Browser / PWA
    -> FastAPI (/api/* JSON, / static SPA)
        -> SQLAlchemy
            -> SQLite WAL file
```

Business logic lives in `backend/app/services`, `analytics`, `progression`,
and `program_generator`. API routers stay thin.

Frontend is feature-oriented under `frontend/src/features` and `pages`.

Gym Mode persists every completed set immediately via `PATCH /api/sessions/{id}/sets/{setId}`.
Active session state is stored on the server (`status=in_progress`), so a refresh
reloads the workout. Rest timers use `Date.now()` end timestamps in `localStorage`.

Assistants such as Muse use the MCP server at `/mcp` (`backend/app/connector`). It runs
in the same process, checks a connector key, and calls the same services as the API.
Every tool is marked as reading, adding or changing data.

`schedule_service` decides what is planned for a date: the active program's weekday, unless a
`planned_workouts` row moves, changes or cancels that day, plus workouts planned for that date only.
Dates follow the time zone in the user's profile, or the server's when it is not set.

Units: stored metric (kg/cm) internally; displayed using the profile unit preference.
