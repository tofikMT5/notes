# Chapterly

A responsive digital study-book storefront built with Next.js App Router, PostgreSQL and Drizzle ORM. The catalogue, customers, purchases, sessions, file attachments and support conversations are persisted in PostgreSQL.

## Start here

- `/`: select class and board to automatically see matching books, with each subject shown on its book card. Sort, switch views, save a book, inspect its syllabus and read a separately generated three-page preview.
- The non-dismissible **Demo activity** feed includes a simulated purchase counter seeded at **449**. It increases by one per minute throughout the day. Its initial timestamp is saved in PostgreSQL, so refreshing the page or restarting the app does not reset it. Names, activity and counts are explicitly labelled simulated; they never create sales, affect revenue or add CRM contacts.
- `/library`: purchased PDF downloads and device-local saved books.
- `/account`: create a student account or sign in. Guest orders on the current device are transferred to the signed-in account, never linked by an unverified email address alone.
- `/support`: FAQs, private ticket creation, order selection, ticket tracking and administrator replies.
- `/terms`: original/personal handwritten notes, the education mission, permission to resell purchased Chapterly-owned notes, verified-purchase PDF delivery and contact/support terms. The current preview and its simulated purchases are clearly distinguished from final handwritten content and live orders.
- `/admin`: password-protected catalogue, customer CRM, delivery status and ticket resolution.

## Local development

Set `DATABASE_URL`, install dependencies, start PostgreSQL, and run `npx drizzle-kit push` before `npm run dev`. The initial catalogue is seeded on first access. The eight example books contain original demonstration lessons; they do not claim government endorsement or replace an official textbook. Replace them with your licensed content before selling.

## Private administrator setup

In this sandbox `ADMIN_PASSWORD` is set directly in the root `.env` file (the owner's chosen value); `.env.example` only documents the configuration shape and never contains credentials. The same password also exists as a durable salted scrypt hash in `chapterly_admin_credentials`, so administrator sign-in survives even if the environment file is lost. Never ship the password to a browser bundle, and there is no public default password or unauthenticated administrator signup.

On a new environment, run `npx tsx scripts/setup-admin.ts` from a trusted server shell after applying the schema. It generates a private password when needed, saves it in `.env.local` with restrictive file permissions, and stores only a salted scrypt hash in `chapterly_admin_credentials`. Existing administrator credentials are retained, not silently reset. The database-backed hash keeps sign-in configured if a temporary local environment file is lost. Alternatively, configure `ADMIN_PASSWORD` in your secret manager; an explicitly configured server environment value takes precedence.

To intentionally change credentials, supply a new strong `ADMIN_PASSWORD` to the setup command with `--rotate`, update the deployment secret to match and restart the app. Rotation invalidates administrator sessions. Back up the database and retain credentials privately.

## Sign-in and embedded previews

Student sign-in requires a registered account; use **Create account** for a new email. Passwords require 8–128 characters. Administrator sign-in uses the private configured password, not a student account.

Sessions use expiring opaque tokens hashed in PostgreSQL. Ordinary browsing uses HttpOnly SameSite=Lax cookies. On HTTPS, a separate Secure, HttpOnly, SameSite=None, **Partitioned** cookie supports cross-site embedded previews (CHIPS). Both cookies reference the same server-side session, and logout invalidates the token and expires the current cookies. Same-origin request checks remain enabled.

Both login screens confirm the new session before showing success. A browser that refuses the session sees an explanation and an **open in a new tab** fallback instead of a false success or endless loading. Browsers that disable all cookies cannot maintain sign-in; allow essential cookies or use the standalone HTTPS site. Partitioned iframe sessions are intentionally isolated by the embedding site's browser partition.

## Demo checkout (default)

`PAYMENT_MODE=demo` makes no banking or email requests. A completed demo order is visibly marked, saves the requested email and phone in the admin CRM and unlocks a demonstration PDF in the buyer's library. Demo orders are not revenue. A demo checkout never releases an administrator-uploaded full PDF. Free previews contain at most the first three pages.

The required checkout consent links to Terms & Conditions. Each new accepted order records the server-controlled terms version and acceptance timestamp. Existing historical orders are not falsely marked as accepting newer terms.

## Enable real Razorpay payments and PDF email delivery

1. Configure `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` on the server. Start with Razorpay test credentials. Enable automatic capture in Razorpay.
2. Configure a webhook for **payment.captured** at `https://your-domain/api/razorpay/webhook`, and set its secret in `RAZORPAY_WEBHOOK_SECRET`.
3. Verify a sender domain with Resend. Set `RESEND_API_KEY` and `EMAIL_FROM` to the verified sender. This sends the actual purchased PDF as an email attachment to the address entered at checkout, including Gmail addresses.
4. Set `PAYMENT_MODE=live` to activate the gateway integration. That setting activates Razorpay; the type of Razorpay key determines test vs real charges. Use HTTPS, `COOKIE_SECURE=true` and a strong unique administrator password.
5. Rebuild/restart the app. Test the full flow with test keys and your verified email before switching to live keys. The sandbox validation does not exercise external payment or email services.

The server calculates the price and creates the provider order. Checkout verifies the HMAC signature and independently checks capture status, amount, currency and order association. The signed webhook also fulfils the purchase if the student closes the tab. An atomic email claim and Resend idempotency key avoid repeated delivery. Failed/unconfigured email is reported honestly in the CRM; paid students still have library access and administrators can retry delivery.

## Documents and content management

Upload unencrypted PDFs (4–1,500 pages, up to 8 MB) in Admin studio → Add book. Pick a cover, enter subject/class/board, list chapter names and set a price. File bytes live in a separate private database table, not under `public/`. The server copies the first three pages into a separate PDF. Full downloads require a valid session with a fulfilled order. Unpublish a book to remove it from discovery without revoking access for its buyers. Use versioned backups when replacing PDFs.

The supplied Terms page reflects the requested resale permission for Chapterly-owned notes. Verify authorship, third-party permissions and the legal wording before publishing your final handwritten content; a board label or this template is not evidence of an official endorsement.

## Security and privacy

- Passwords are salted and hashed with scrypt. Opaque session tokens are hashed at rest and have expiry dates. Administrator sessions expire after 8 hours; student/guest sessions after 30 days.
- Same-origin checks, database-backed request limits, server-side validation, parameterised ORM queries and private/no-store responses protect sensitive operations.
- Optional Google reCAPTCHA v2: configure **both** `RECAPTCHA_SITE_KEY` and `RECAPTCHA_SECRET_KEY`, plus `RECAPTCHA_HOSTNAME` for your domain. The server verifies the token with Google. With no Google credentials, one-time expiring arithmetic challenges provide a lightweight demo check, not equivalent bot protection.
- No advertising or analytics cookies. Footer → Cookie preferences controls optional device-local catalogue filter persistence. Bookmarks are local to the device. Essential sessions are created only when needed.
- Cookie settings are privacy controls, not an anti-hacking guarantee. No service can promise 100% security. Before production, perform a security and privacy review, tighten infrastructure rate limits, rotate credentials, configure backup/retention policies, monitor payment/email errors and verify content rights and student-data consent requirements.

## Validation

Run `npx next typegen`, `npm exec tsc -- --noEmit --pretty false`, and `npm run build`. With the local demo server running on port 3000:

- `npx tsx scripts/storefront-smoke-test.ts`: class/board auto-filtering, visible subjects, legacy-filter migration, the 449-based minute-by-minute counter and four responsive screen sizes.
- `npx tsx scripts/auth-terms-smoke-test.ts`: both authentication flows, wrong-password rejection, persistence/logout, a real cross-site HTTPS iframe, partitioned cookies, blocked-cookie fallbacks, Terms links/consent and the persistent demo counter. Requires the private administrator password and the local arithmetic challenge.
- `PAYMENT_MODE=demo npx tsx scripts/smoke-test.ts`: full demo purchase, accepted-terms record, PDF downloads, guest-to-student migration, second-device sign-in, protected CRM, ticket resolution, uploads, catalogue editing and cookie preferences.

Tests clean up their synthetic accounts and orders. Install Chromium with `npx playwright install chromium --with-deps` if required. `/api/health` verifies PostgreSQL connectivity. Hero artwork and textbook mockups are local compressed WebP assets; fonts are self-hosted. Preview, checkout and admin functionality is code-split, with reduced-motion support and responsive mobile navigation.
