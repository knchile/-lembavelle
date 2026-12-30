# Deployment

## Recommended low-cost stack

| Concern | Service | Cost to start |
| --- | --- | --- |
| App hosting | **Vercel** (Next.js native) | Hobby is free, but it is limited to non-commercial use and daily crons. Use **Pro (~$20/mo)** once you sell. |
| Database | **Neon** PostgreSQL | Free tier (0.5 GB). Paid from ~$19/mo. |
| Private books | **Cloudflare R2** | 10 GB free, **no egress fees**. |
| Images | **Cloudinary** | Free tier (25 credits/mo). |
| Email | **Brevo SMTP** (or Zoho / Hostinger mail) | 300 emails/day free. |
| Payments | **Lipila** | Per-transaction fees. |

All other software is open source.

> **Hostinger alternative.** If you prefer to stay on Hostinger, deploy to a **Hostinger VPS** (KVM 2 or higher) with Node 20+, PostgreSQL, PM2 and Nginx. With a persistent, backed-up disk you can set `ALLOW_LOCAL_STORAGE=true` instead of using R2.
>
> Run the reconcile endpoint from the system crontab every 10 minutes:
>
> ```bash
> curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://www.lembavelle.com/api/cron/reconcile
> ```
>
> Hostinger **Horizons** and shared hosting cannot run this app because it needs a Node server and PostgreSQL.

## Step by step (Vercel + Neon + R2)

### 1. Database (Neon)

Create a project in the region nearest your users (e.g. `aws-eu-central-1`; Neon has no African region yet). Copy the **pooled** connection string into `DATABASE_URL`.

Run the migrations from your machine:

```bash
DATABASE_URL="postgres://…" npm run db:migrate
```

```bash
DATABASE_URL="postgres://…" npm run db:seed
```

```bash
DATABASE_URL="postgres://…" npm run admin:create -- --email you@lembavelle.com --name "Your Name" --role super_admin
```

### 2. Private storage

**On Vercel (simplest):** in the project, open Storage → Create → Blob, set access to **Private**, and connect it to Production and Preview. Redeploy. That covers book files and images; R2 and Cloudinary are then optional. See [ENVIRONMENT.md](ENVIRONMENT.md#private-storage-vercel-blob-recommended-on-vercel).

**Elsewhere (Cloudflare R2 or any S3-compatible bucket):**

1. Create a bucket such as `lembavelle-books`. **Do not** enable public access or a public domain.
2. Create an API token with *Object Read & Write* for that bucket only. Set `S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`.
3. Add this **CORS policy** to the bucket. It is required because browsers upload directly and the reader fetches signed links:

```json
[
  {
    "AllowedOrigins": ["https://www.lembavelle.com"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

Add `http://localhost:3000` to `AllowedOrigins` if you test locally against R2.

### 3. Cloudinary

Copy the cloud name, API key and API secret into the `CLOUDINARY_*` variables.

### 4. Email

Create SMTP credentials and set the `SMTP_*` variables and `EMAIL_FROM`. Add the provider's **SPF and DKIM** DNS records for `lembavelle.com`, otherwise emails will land in spam.

### 5. Vercel

1. Import the GitHub repository. The framework is detected automatically.
2. Add all variables from [ENVIRONMENT.md](ENVIRONMENT.md) for *Production*:
   - `APP_URL=https://www.lembavelle.com`
   - a strong `APP_SECRET`
   - `CRON_SECRET`
   - `LIPILA_ENVIRONMENT=production` once you are ready to take real money. Use separate sandbox values for *Preview*.
3. Deploy, then add the domains `www.lembavelle.com` and `lembavelle.com` (redirect the apex domain to `www`).
4. **Cron**: `vercel.json` schedules `/api/cron/reconcile` hourly. It is only a backstop, since webhooks and the checkout status page confirm payments straight away. Running it more often keeps a free Neon database awake around the clock and uses up its monthly compute quota. The Hobby plan only allows **daily** crons. On Hobby, use a free external scheduler such as cron-job.org instead, calling the endpoint with the `Authorization: Bearer <CRON_SECRET>` header.

### 6. Lipila

Follow [LIPILA.md](LIPILA.md):
- Verify the endpoints.
- Set the keys.
- Run the sandbox tests.
- Then switch to production keys.

### 7. Go-live checks

Work through [TESTING_CHECKLIST.md](TESTING_CHECKLIST.md) against the production URL with a real K1 test book. Then unpublish the test book and refund the test payment manually.

## Releasing schema changes

1. Edit `src/db/schema.ts`.
2. Run `npm run db:generate` and review the SQL in `drizzle/`.
3. Commit, then run `npm run db:migrate` against production **before** (or as part of) deploying the code that needs it. Additive changes are safe to run first.

## Backups and recovery

- **Neon**: point-in-time restore is included (the retention window depends on your plan). Also take a weekly logical backup:

  ```bash
  pg_dump "$DATABASE_URL" -Fc > lembavelle-$(date +%F).dump
  ```

  Store it outside Neon, for example in a separate R2 bucket.
- **R2**: enable object versioning, or periodically copy the bucket with `rclone`. Manuscripts are not reproducible.
- **Cloudinary**: covers can be re-uploaded by authors, but a periodic export is still advisable.
- **Restore test**: once a quarter, restore a backup into a Neon branch and run the app against it.

## Monitoring

- Vercel → Logs: look for `[email]`, `Lipila` and `payment.*` errors.
- Admin → Payments: there should be no payments stuck in *pending* or *unknown* for longer than a few hours.
- Admin → Audit log: review it weekly.
- **Outage alerts (built in):** when any page, action or API route fails on the server in production, the owner gets an email. The email goes to `ALERT_EMAIL`, or to `SMTP_USER` if that isn't set. There's at most one email per kind of failure every 15 minutes, and sending it never touches the database. The hourly cron also hits the database, so a database outage is reported within an hour even with no visitors.
- **Uptime monitor (free):** point UptimeRobot, or a similar service, at `/api/health` every 5 minutes. It doesn't touch the database, so it costs nothing on Neon. It catches the whole site being unreachable, such as a Vercel, domain or DNS problem. `/api/health?db=1` also checks the database, but it wakes Neon each time, so poll it no more often than hourly, if at all.
