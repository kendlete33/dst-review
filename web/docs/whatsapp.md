# WhatsApp task capture

Send text to the Twilio WhatsApp sandbox (or a registered WhatsApp sender) to create a shared-workspace task. Only configured sender numbers are allowed; they all create tasks in the same shared workspace. No Google session or task API token is needed: the webhook validates Twilio's signature, account, sender, and recipient before writing anything.

## Configure

Start by activating the WhatsApp Sandbox in the [legacy Twilio Console](https://www.twilio.com/console/sms/whatsapp/sandbox), accepting its terms and joining from your phone using the displayed `join ...` message or QR code. The steps below use that sandbox. Confirm its number in the console; Twilio documents the legacy sandbox number as `+14155238886`, so its incoming recipient setting is `WHATSAPP_TO=whatsapp:+14155238886`. See [Twilio's sandbox guide](https://www.twilio.com/docs/whatsapp/sandbox).

The newer Console's **Try out WhatsApp** is a different trial flow. It offers **Inbound → Auto-Reply settings → Custom** for adding a webhook, but its [documented trial limitations](https://www.twilio.com/docs/usage/trials/try-out-whatsapp#receive-and-reply-to-whatsapp-messages) say direct TwiML XML responses are unsupported. This integration returns TwiML for confirmations, so changing the console instructions alone does not establish compatibility with that flow. Use the legacy sandbox for this implementation. If your account cannot access it, the new trial's reply mechanism needs investigation before adapting the code. Do not assume the new trial uses the legacy sandbox number; trial numbers can vary.

1. Add these variables to the web service's private environment. Keep credentials in your deployment settings, never in committed files or chat:

   | Variable | Value |
   | --- | --- |
   | `TWILIO_ACCOUNT_SID` | Account SID from the Twilio account hosting your sandbox (`AC…`) |
   | `TWILIO_AUTH_TOKEN` | That account's primary Auth Token; an API key secret will not validate webhooks |
   | `WHATSAPP_WEBHOOK_URL` | `https://YOUR-DOMAIN/api/webhooks/whatsapp`; enter this same URL in Twilio in step 3 |
   | `WHATSAPP_ALLOWED_FROM` | One or more comma-separated senders, e.g. `whatsapp:+447700900001,whatsapp:+447700900002` |
   | `WHATSAPP_TO` | The sandbox number shown in your Twilio console, prefixed with `whatsapp:` |
   | `WHATSAPP_TIME_ZONE` | Optional IANA timezone; defaults to `Europe/London` |
   | `DATABASE_URL` | Existing database connection |

   Use international numbers with `+`, no spaces within a number, and the `whatsapp:` prefix on every entry. Spaces around commas are allowed. Existing single-number values still work; the variable keeps the name `WHATSAPP_ALLOWED_FROM`. Empty entries (including a trailing comma) or malformed numbers disable the whole webhook (`503`). Redeploy/restart after changing the environment variable.

   The webhook URL must be HTTPS, with no query string, fragment or trailing slash. An explicit public URL avoids signature failures caused by proxy host/protocol rewriting. Missing or invalid configuration disables the webhook (`503`).

2. Apply the additive `0008_whatsapp_messages.sql` migration through the existing migration workflow **after inspecting migration history and backing up the database**. See [deployment instructions](../README.md#deploy-to-vercel). Do not run all pending migrations blindly: older migration `0003` deletes notes. This change only adds `whatsapp_messages`; it does not alter existing tasks or notes. Vercel does not automatically apply migrations.

3. Deploy/redeploy with the variables above. In the **legacy Console → Sandbox settings → Sandbox configuration**, set **When a message comes in** to the exact `WHATSAPP_WEBHOOK_URL`, method **POST**, and save. Do not put this URL in the status callback field. The endpoint must be reachable by Twilio; deployment protection can block preview URLs before the app sees the request.

4. Join the sandbox from each allowlisted phone using Twilio's join instructions. Send `Test WhatsApp capture`. Expect an `Added:` reply and a task in Inbox. Then try `Call plumber @home #repairs P1 due:tomorrow` and check the project, tag, priority and due date in Dstask.

## Supported text

- Plain or forwarded text becomes one task. The summary must be 1–500 characters.
- Existing quick-entry syntax works: `@home`, `@"Client work"`, `#tag`, `P0`–`P3`, `due:today`, `due:tomorrow`, `due:YYYY-MM-DD`, and `due:none`.
- Relative dates use the configured timezone; due dates use the app's existing date-only storage convention.
- Messages without a project go to Inbox, with priority P2 and no deadline by default.
- Free-form phrases such as “next Friday” remain text; there is no AI date extraction.
- Photos, voice notes and files (including messages with captions) are rejected with a text-only explanation. Invalid task input produces guidance without a task.

## Delivery and troubleshooting

The response is TwiML: Twilio sends the confirmation within the user-initiated reply window. There is no outbound REST call or background worker. The handler uses the [official signature validator](https://www.twilio.com/docs/usage/security) and [TwiML replies](https://www.twilio.com/docs/messaging/twiml/message).

SvelteKit's default production CSRF check rejects Twilio's form POST before hooks run. `svelte.config.js` delegates that check to `guardFormOrigin` in the server hook, which preserves the same-origin requirement for form writes everywhere except the exact POST webhook. That endpoint uses Twilio signatures instead of browser cookies. Keep the configuration and guard together.

Each successful message stores its original confirmation in `whatsapp_messages`. The receipt, task and tags commit atomically. Concurrent or delayed deliveries with the same Twilio Message SID return that confirmation without creating another task. Receipts survive task deletion, so a retry cannot resurrect a deleted task. A confirmation may itself be delivered twice if Twilio retries; task creation remains deduplicated. A new message with identical text intentionally creates a new task.

- `403`: check Auth Token, exact public URL, Account SID, sender membership in `WHATSAPP_ALLOWED_FROM`, and the recipient number. Browser cookies and task API tokens do not authenticate this endpoint.
- `503`: check environment variables, timezone, database availability, and whether migration 0008 was applied. A write failure logs only a generic error and returns a failure to Twilio; no success confirmation is sent. Use Twilio's debugger to inspect delivery failures. After a failure, check Dstask before manually resending: a lost response can occur after a successful commit, and a new message has a different SID.
- No reply: check sandbox membership, webhook method, public reachability and Twilio's debugger. Sandbox membership/testing restrictions are controlled by Twilio; rejoin when prompted.
- Receipts retain confirmation text (including task details) for deduplication, even after task deletion. They contain no Auth Token or raw webhook payload. Do not prune them without accepting that old deliveries can create tasks again.

## Verification

Run `pnpm --filter dstask-web test`, `pnpm --filter dstask-web check`, and `pnpm --filter dstask-web build`.

After building, run `WHATSAPP_TEST_PRODUCTION=1 node --test tests/whatsapp-production.test.ts` from `web/`. This exercises the compiled SvelteKit server with synthetic credentials: a signed Twilio form reaches the handler, unsigned requests fail, and other cross-site form submissions stay blocked. No real messages or database writes are made.

The PostgreSQL integration test is opt-in. Set `WHATSAPP_TEST_DATABASE_URL` to a **disposable local PostgreSQL cluster** with permission to create databases, then run `node --test tests/whatsapp-store.test.ts` from `web/`. It creates a uniquely named database, applies the repository migrations there, exercises concurrent retries, deletion and rollback, then drops that test database. Never point this variable at production. The normal suite skips this test when the variable is unset.
