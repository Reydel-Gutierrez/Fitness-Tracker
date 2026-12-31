# Data model

SQLAlchemy models in `backend/app/models`.

Core tables:

- `users`, `user_profiles`
- `body_measurements` — append-only history
- `goals`
- `exercises` — seed (`user_id` null) and custom (`source=custom`). Seed image paths are dataset-relative (`Barbell_Squat/0.jpg`); files live in `data/exercise-images` and are served from `/media/exercises`.
- `workout_templates`, `workout_template_exercises`, `prescribed_sets`
- `programs`, `program_workouts` — templates referenced by weekday
- `planned_workouts` — a workout for one date. It has its own template (`created_from=plan`, hidden from the library).
  `replaces_*` name the program day it stands in for, and a row without a template takes that day off.
- `workout_sessions`, `performed_exercises`, `performed_sets`, `cardio_performances`
  Session rows snapshot prescription fields so later template edits never rewrite history.
- `foods`, `nutrition_entries`, `nutrition_targets`
- `weekly_checkins`, `weekly_reports`
- `progression_recommendations` — suggestions only; never auto-applied
- `connector_keys` — keys for outside assistants. Only a SHA-256 hash is stored, and a key opens `/mcp` and nothing else.

Indexes exist on user + date fields used by history and analytics.
