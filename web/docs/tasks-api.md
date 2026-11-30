# Tasks API

The Tasks API lets trusted agents manage tasks in the shared workspace. Set a random `TASKS_API_TOKEN` of at least 32 characters in the web service environment (`openssl rand -hex 32`). Send it as `Authorization: Bearer <token>` over HTTPS. This token is separate from `NOTES_API_TOKEN`; a Google browser session or notes token does not authorize task access. A missing configuration returns `503`, and a missing or invalid task token returns `401`.

| Method | Path | Result |
| --- | --- | --- |
| `GET` | `/api/v1/tasks` | `{ "tasks": [...] }`, newest created first |
| `GET` | `/api/v1/tasks?completed=false` | Open tasks; use `true` for completed tasks |
| `GET` | `/api/v1/tasks/{id}` | `{ "task": { ... } }` |
| `POST` | `/api/v1/tasks` | Create; returns `201`, the task, and its `Location` |
| `PATCH` | `/api/v1/tasks/{id}` | Update supplied fields, including `completed`; returns the task |
| `DELETE` | `/api/v1/tasks/{id}` | Permanently delete; returns `204` |

Requests for `POST` and `PATCH` use JSON. Creation requires `summary` (1–500 characters). Optional fields are `project` (up to 100 characters), `priority` (`P0`–`P3`, default `P2`), `dueDate` (`YYYY-MM-DD` or `null`), `description` (up to 50,000 characters of Markdown; a scratch field on the task, not a notebook entry), `tags` (up to 20 strings of letters, numbers, `_`, or `-`), `noteId` (the UUID of the note this task came out of, or `null`), and `completed` (boolean, default `false`). Empty project and description strings become `null`; tags are lowercased and deduplicated. `PATCH` accepts any nonempty subset of these fields. Send `dueDate: null` to clear a deadline. Unknown fields are rejected, including `userId` and server-managed timestamps.

Responses include task `id`, `summary`, `project`, `priority`, `description`, `noteId`, `dueAt`, `completed`, `completedAt`, `createdAt`, `updatedAt`, and `tags`. Dates are ISO 8601 timestamps; a `dueDate` input becomes midnight UTC in `dueAt`. Successful completion sets `completedAt`; reopening clears it. Deleting a task also removes its tag and dependency links. All responses use `Cache-Control: no-store`. Errors return `{ "error": "..." }`.

```sh
curl -H "Authorization: Bearer $TASKS_API_TOKEN" \
  'https://YOUR-DSTASK-HOST/api/v1/tasks?completed=false'

curl -X POST https://YOUR-DSTASK-HOST/api/v1/tasks \
  -H "Authorization: Bearer $TASKS_API_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"summary":"Review proposal","project":"Client work","priority":"P1","dueDate":"2026-10-17","tags":["review"]}'

curl -X PATCH https://YOUR-DSTASK-HOST/api/v1/tasks/TASK_ID \
  -H "Authorization: Bearer $TASKS_API_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"completed":true}'
```

The API covers shared-workspace tasks. `noteId` must name an existing note; a task whose note is later deleted keeps the task and clears the link. The API does not manage dependency links or offer per-agent permissions. Rotate access by replacing `TASKS_API_TOKEN` and restarting the service.
