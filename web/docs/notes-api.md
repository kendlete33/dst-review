# Notes API

The Notes API is a small JSON interface for trusted agents. It uses a separate bearer token; Google browser sessions do not authorize these endpoints. The token grants access to every note in the shared workspace, so give it only to agents you trust with the entire notebook.

Set `NOTES_API_TOKEN` to a random secret of at least 32 characters in the web service environment. Generate one with `openssl rand -hex 32`. Keep it out of Git and send it in the `Authorization: Bearer <token>` header over HTTPS. Without a configured token, the API returns `503`; without a valid bearer token, it returns `401`. Rotation is currently done by replacing the environment variable and restarting the service. There is one shared token, with no per-agent scopes or individual revocation yet.

All routes start with `/api/v1/notes`. They return JSON, except successful deletion, which returns `204` with no body. Responses use `Cache-Control: no-store`.

| Method | Path | Result |
| --- | --- | --- |
| `GET` | `/api/v1/notes` | `{ "notes": [...] }`, newest first; summaries include a plain-text `preview` and omit `body` |
| `GET` | `/api/v1/notes?folder=Work` | Notes assigned to the top-level `Work` directory; `folder=` finds unfiled notes |
| `GET` | `/api/v1/notes/{id}` | `{ "note": { ... } }`, including the raw ProseMirror JSON `body` |
| `POST` | `/api/v1/notes` | Create; returns `201`, the note, and its `Location` |
| `PATCH` | `/api/v1/notes/{id}` | Update supplied fields; returns the updated note |
| `DELETE` | `/api/v1/notes/{id}` | Permanently delete; returns `204` |

Notes have `id`, `title`, `body`, `folderPath`, `createdAt`, and `updatedAt`. `folderPath` names a project: the same flat namespace tasks group by, so a project named by a task is available here and vice versa. To list the tasks that came out of a note, use `GET /api/v1/tasks?noteId={id}`. Timestamps are ISO 8601 strings. `body` is the raw ProseMirror document object, stored as JSONB; create defaults to an empty document. Creation requires `title` and accepts optional `body` and `folderPath`. `PATCH` accepts any nonempty subset of those three fields. Titles are 1–200 characters after trimming; bodies are limited to 200,000 bytes, 48 levels, and 10,000 document elements. `folderPath` must name an existing top-level directory or be `null`/`""` for unfiled. Unknown request fields are rejected. Errors return `{ "error": "..." }` with an appropriate HTTP status.

```sh
curl -H "Authorization: Bearer $NOTES_API_TOKEN" \
  https://YOUR-DSTASK-HOST/api/v1/notes

curl -X POST https://YOUR-DSTASK-HOST/api/v1/notes \
  -H "Authorization: Bearer $NOTES_API_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Agent research","body":{"type":"doc","content":[{"type":"heading","attrs":{"level":1},"content":[{"type":"text","text":"Findings"}]},{"type":"paragraph","content":[{"type":"text","text":"Research summary."}]}]},"folderPath":null}'
```

The API does not create or rename projects. Use the Notes page or create a task with a new `@project` to register one, then assign notes to it through the API. It does not provide edit conflict detection; agents should fetch a note immediately before changing it and avoid concurrent writes to the same note.
