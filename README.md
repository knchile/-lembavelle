# lembavelle. — *A world within words*

A publishing and book-selling marketplace for independent African authors. Authors publish and sell eBooks (EPUB/PDF) and print editions. Readers buy with mobile money or card through **Lipila** and read in the browser. Editors moderate every title.

> Every story deserves to be read.

## What's included

| Area | Highlights |
| --- | --- |
| **Storefront** | Home (featured, categories, featured authors, recent, bestsellers by real sales, Reading Room, newsletter), Discover with filters/sort/search, category, author and publisher pages, book pages with Schema.org `Book` data, previews |
| **Readers** | Registration with email verification, guest checkout, library, online EPUB/PDF reader (font size, light/sepia/dark, TOC, bookmarks, resume position), limited downloads, verified-purchase reviews, follow authors, notifications |
| **Audiobooks** | One file per chapter, free sample chapter, admin approval, browser player with chapters, speed and resume. Included with the eBook |
| **Authors** | Author registration, public profile, book submission (drafts → review → published), staged edits to live books, sales and earnings dashboards, withdrawal requests |
| **Payments** | Lipila mobile money (MTN, Airtel, Zamtel) and card. Payments are verified on the server, webhooks are signed and de-duplicated, fulfilment is idempotent, and a reconciliation cron catches missed callbacks. Payment success is never simulated |
| **Finance** | Immutable per-sale earnings ledger with a configurable commission (default 80% author / 20% platform), a holding period, a minimum withdrawal and manual payouts. Duplicate payments are flagged for refund |
| **Admin** | Overview, book moderation (approve, reject, feature, bestseller, unpublish, remove), pending-edit diffs, users (suspend, roles), orders, payments, withdrawals, reports with CSV export, reviews, categories, Reading Room CMS, site pages, banners, newsletter, messages, settings, audit log |
| **Security** | RBAC (super_admin, admin, editor, author, reader), scrypt passwords, hashed DB sessions, rate limits, private file storage with 2–5 minute signed URLs, upload checks on file content (magic bytes), XSS-safe Markdown, CSV-injection-safe exports, security headers |

## Stack

**Next.js 15** (App Router, Server Actions), **React 19**, **TypeScript**, **Tailwind CSS v4**, **PostgreSQL** with **Drizzle ORM**, **Cloudflare R2** or any S3-compatible store (private books), **Cloudinary** (public images), SMTP email, **Vitest**.

Everything is open source. Paid services are only needed for hosting, the database, storage and email, and each one has a free tier. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Quick start (local)

```bash
npm install
```

```bash
cp .env.example .env.local   # fill in APP_SECRET and DATABASE_URL at minimum
```

```bash
npm run db:migrate
```

```bash
npm run db:seed              # categories + site pages (no fake books or users)
```

```bash
npm run admin:create -- --email you@example.com --name "Your Name" --role super_admin
```

```bash
npm run dev
```

In development:
- Files are stored under `.data/`.
- Emails are printed to the console instead of being sent, including verification links.
- Checkout creates real orders but refuses to take payment until `LIPILA_API_KEY` is set. Use the Lipila **sandbox** key to test payments end-to-end.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` / `lint` / `test` | Quality gates (`test` = Vitest unit tests) |
| `npm run db:generate` | Generate a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Seed categories and CMS pages (idempotent) |
| `npm run admin:create` | Create or promote an administrator (password prompted, never hard-coded) |

## Documentation

- [Environment variables](docs/ENVIRONMENT.md)
- [Lipila integration](docs/LIPILA.md), which covers **what must be verified before going live**
- [Admin setup](docs/ADMIN_SETUP.md)
- [Author onboarding](docs/AUTHOR_ONBOARDING.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Testing checklist](docs/TESTING_CHECKLIST.md)

## Project layout

```
src/
  app/(site)/        public site, auth, cart/checkout, library, account
  app/dashboard/     author dashboard
  app/admin/         administration
  app/read/          full-screen reader
  app/api/           uploads, protected file access, Lipila webhook, cron, exports
  actions/           server actions (all re-check auth + roles)
  server/            domain logic: auth, payments, earnings, storage, catalog…
  db/schema.ts       database schema (Drizzle)
  components/        UI
drizzle/             SQL migrations
scripts/             migrate, seed, create-admin
tests/               unit tests
docs/                guides
```

## A note on content protection

Purchased books are kept in private storage and are only served through short-lived, user-bound signed links after an entitlement check on the server, with download limits. **No web-based protection is absolute.** A determined user can still capture what is displayed on their screen. These measures stop casual sharing and hotlinking. They are not DRM.
