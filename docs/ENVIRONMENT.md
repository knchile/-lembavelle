# Environment variables

All configuration comes from environment variables. Copy `.env.example` to `.env.local` for development. In production, set the variables in your host's dashboard (Vercel → Project → Settings → Environment Variables). **Never commit real values.** Secrets are only read on the server and are never sent to the browser. No variable uses the `NEXT_PUBLIC_` prefix.

## Core (required)

| Variable | Example | Notes |
| --- | --- | --- |
| `APP_URL` | `https://www.lembavelle.com` | Public base URL. Used for canonical URLs, the sitemap, email links, Lipila callback/back URLs and Open Graph. Change it here to move domains. |
| `SITE_NAME` | `lembavelle.` | Display name. |
| `APP_SECRET` | `openssl rand -base64 48` | **Required, at least 32 characters in production** (the app refuses to start without it). Signs local file links, upload tokens and guest order tokens. Rotating it invalidates outstanding links and tokens. |
| `CRON_SECRET` | random string | Protects `/api/cron/reconcile`. Vercel Cron sends it automatically as `Authorization: Bearer …`. |
| `DATABASE_URL` | `postgres://…` | PostgreSQL connection string. Use Neon's **pooled** endpoint on serverless hosts. |
| `DATABASE_POOL_MAX` | `5` | Connections per server instance. |

## Lipila (payments)

| Variable | Notes |
| --- | --- |
| `LIPILA_ENVIRONMENT` | `sandbox` (default) or `production`. |
| `LIPILA_API_KEY` | API key from the Lipila dashboard for that environment. Sent as the `x-api-key` header. **Without it, checkout refuses to take payment.** It never pretends to succeed. |
| `LIPILA_WEBHOOK_SECRET` | Webhook signing secret (`whsec_…` or base64). When set, unsigned or invalid callbacks are rejected with 401. Even when it is not set, a callback is only treated as a hint and the payment is always re-verified with Lipila's status API. **Set it in production.** |
| `LIPILA_BASE_URL` | Optional override of the API base URL. Defaults: sandbox `https://api.lipila.dev`, production `https://blz.lipila.io`. |
| `LIPILA_TIMEOUT_MS` | Optional request timeout (default 30000). |

`LIPILA_SECRET_KEY` (mentioned in the original brief) is **not used**. Lipila's API authenticates with the API key alone, and webhook signatures use the webhook secret. See [LIPILA.md](LIPILA.md).

## Private storage: Vercel Blob (recommended on Vercel)

Create a **private** Blob store in the Vercel project (Storage → Create → Blob, access *Private*) and connect it to Production and Preview. The connection adds `BLOB_STORE_ID`, and on Vercel the SDK authenticates with the project's rotating OIDC token, so no key needs to be copied anywhere. `BLOB_READ_WRITE_TOKEN` is the static alternative, for example for local testing against the store.

When a Blob store is connected (and no `S3_*` bucket is set), it holds:

- **Book files** under `books/`. Browsers upload with a presigned URL scoped to one pathname, content type and size (`/api/uploads/blob`). Files are checked server-side before they are attached, and are only ever read through `/api/files` with short-lived, user-bound links issued after the purchase or ownership check.
- **Images** under `covers/`, `author_photos/`, `articles/` and `banners/` (when Cloudinary is not set). They are served by `/media/...`, which only serves those folders and caches responses for a year.

## Private book storage (S3-compatible: Cloudflare R2, AWS S3, Backblaze B2, MinIO)

Takes precedence over Blob when set.

| Variable | Notes |
| --- | --- |
| `S3_ENDPOINT` | e.g. `https://<accountid>.r2.cloudflarestorage.com` |
| `S3_REGION` | `auto` for R2 |
| `S3_BUCKET` | A **private** bucket. Never enable public access. |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | A token scoped to this bucket only (Object Read & Write). |
| `S3_FORCE_PATH_STYLE` | `true` for MinIO and some providers. |
| `ALLOW_LOCAL_STORAGE` | `true` stores files under `.data/` in production. Only use this on a server with a **persistent, backed-up disk**, such as a VPS. **Never on Vercel**, because its filesystem is ephemeral. |

## Public images (Cloudinary, optional)

`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Browsers upload directly using a server-generated signature, and the secret never leaves the server. Only image URLs from your own Cloudinary account (or this site's `/media` images) are accepted. Without Cloudinary, images go to the Blob store.

## Email (SMTP)

`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`. Any SMTP provider works: Brevo (free tier of 300/day), Zoho, Amazon SES, or Hostinger mail. When SMTP is unset, emails are written to the server log instead of being sent. Email failures never block payments or other core flows.

## Newsletter

`NEWSLETTER_PROVIDER=database` (default) stores subscribers in the database, and admins can export them as CSV. Set `NEWSLETTER_PROVIDER=brevo` together with `BREVO_API_KEY` and `BREVO_LIST_ID` to sync new subscribers to a Brevo list. To add another provider, implement the interface in `src/server/newsletter.ts`.

## Platform settings (not environment variables)

The following are changed by admins at **Admin → Settings** and stored in the database:
- Commission, minimum withdrawal, earnings holding period, download limit
- Enabled payment methods
- Email toggle, announcement bar, social links, contact email
