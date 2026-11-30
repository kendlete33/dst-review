# WhatsApp task capture

Implement the text-only Twilio sandbox integration agreed in chat: accept configured senders, parse the existing quick-task syntax, create shared-workspace tasks, and reply with their details. Use Europe/London for relative dates by default. Forwarded text works like typed text; media is refused with a text-only explanation.

Follow-up agreed on 2026-10-27: keep `WHATSAPP_ALLOWED_FROM` and accept a comma-separated list of full `whatsapp:+...` addresses, trimming whitespace around entries. Existing single-number settings remain valid. Require every entry to be valid and match the incoming sender exactly; malformed or empty entries disable the integration. All senders use the same shared workspace.

Use Twilio's SDK to validate webhook signatures against an explicitly configured public HTTPS URL. Also check the Twilio account, recipient, and allowed sender. The exact webhook route bypasses browser login but never these checks. Missing configuration fails closed.

SvelteKit's global form-origin check runs before hooks and blocks originless Twilio POSTs. Delegate it to a server-hook guard that preserves the existing checks for every other form write, exempting only POST to the exact signed webhook route. Verify against the compiled production server.

Persist a message receipt and task/tags atomically. A unique message SID prevents concurrent or later redeliveries creating another task, even if the original task was deleted. Store the original confirmation for replay. Database errors return an error, never a success confirmation.

Approaches considered: Twilio sandbox provides the quickest trial; direct Meta adds onboarding work. The user selected the sandbox. Use synchronous TwiML confirmation; no outbound REST credentials/API calls, AI, reminders, or media processing are needed.

Deliver code, tests, an additive database migration, and configuration instructions. Deployment and live account configuration are the next stage.
