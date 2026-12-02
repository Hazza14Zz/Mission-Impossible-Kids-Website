# Brevo e-mail setup (optional)

The app works fully without e-mail. Default is `EMAIL_MODE=mock`: nothing is sent; the queue and files are written to `data/mock_outbox/`.

**Status of testing:** the Brevo integration has been tested only against a mocked HTTP client (payload, base64 attachment, retries, error classes). It has **not** been tested against the real Brevo service.

## To turn on real sending (needs the school's approval and a Brevo account)
1. In Brevo, create an API key and verify a sender address.
2. Copy `.env.example` to `.env` and fill `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`; set `EMAIL_MODE=live`.
3. In the app: Volunteer → Settings → tick "school approved processing of real participant data", set the daily limit (free plan: 300/day).
4. Send ONE test to an address you control, check it arrives with the PDF, before the event.
5. Keys live only in `.env` on this computer. They are never sent to the browser, logs, screenshots or git.

## Behaviour
- Consent box + the address typed twice are required. Duplicate sends to the same address are blocked.
- "Accepted by provider" is not "delivered". Delivered only appears if verified.
- Offline → "Awaiting internet" and automatic retry. Daily limit → "Daily limit reached", resumes the next day. Uncertain results are never silently re-sent; the volunteer decides.
- Addresses are deleted after the retention time (Settings) or with "Delete personal data".
