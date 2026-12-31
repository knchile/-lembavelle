# Admin setup

## 1. Create the first Super Administrator

No administrator credentials are hard-coded or seeded. Create the first one from a trusted machine that has `DATABASE_URL` set:

```bash
npm run admin:create -- --email you@lembavelle.com --name "Your Name" --role super_admin
```

- You are prompted for a password (minimum 12 characters), and nothing is echoed.
- For non-interactive use, set `ADMIN_PASSWORD` for that single command and then clear it from your shell history.
- Running the command for an existing email promotes that account to the given role.

Sign in at `/sign-in`. Your account menu then shows **Administration** (`/admin`).

## 2. Roles

| Role | Can do |
| --- | --- |
| `super_admin` | Everything, including changing roles and removing content from buyers' libraries (only for illegal or infringing content). |
| `admin` | Moderation, users (suspend/activate, feature authors), orders, payments, withdrawals, reports, CMS, settings. |
| `editor` | Review queue (approve, reject, approve edits), reviews, The Reading Room, site pages. No finance or user data. |
| `author` | Own books, sales, earnings and withdrawals only. |
| `reader` | Purchases, library, reviews. |

Every server action and protected API route re-checks the role on the server. Hiding a menu item is never the only protection. Role changes sign the user out everywhere.

## 3. First-day checklist

1. **Admin → Settings**
   - Confirm the integration status panel shows Lipila, storage, Cloudinary and SMTP as configured.
   - Set the commission (default 20%), minimum withdrawal (default K100), holding period (default 7 days), download limit (default 5), payment methods, contact email and social links.
2. **Admin → Categories**: adjust the seeded categories and their order.
3. **Admin → Site pages**: edit About Us, Become an Author, Publishers, Terms and Privacy. **Have the Terms and Privacy pages reviewed by a lawyer**, especially for the Zambia Data Protection Act 2021.
4. **Admin → Homepage banners**: optional promotions.
5. **Admin → The Reading Room**: publish a few launch articles.
6. Invite editors by asking them to register, then set their role under **Admin → Users → (user) → Role**.

## 4. Daily operations

### Review queue (Admin → Books)

1. Open a submission and use **Open securely** to read the manuscript. These links expire, and each access is audited.
2. Check the cover, metadata and price.
3. Then choose one:
   - **Approve & publish**
   - **Approve only**: the author publishes when ready.
   - **Reject** with a reason, which is emailed to the author.

### Submitting a book for an author

If an author can't submit their own draft (or a rejected book), an administrator can do it:

1. Open the book from **Admin → Books → draft** and add anything missing (files, cover, category).
2. Under **Author needs help?**, note how the author agreed, tick the confirmation and choose **Submit for the author**.
3. Review and publish it as usual.

The author is notified, and the audit log records who submitted it and how the author agreed. Editors can't do this.

### Launch posters

When a book goes live for the first time, by any route (Approve & publish, Publish now, or the author publishing an approved book), the site renders two posters from the book's cover, title, category, price and description:

- a 1080×1080 square post
- a 1080×1920 story, with text kept clear of the app controls

It emails both as PNGs plus a two-page PDF, together with the book link and a suggested caption, to:

- the author
- the **contact email** in Admin → Settings

This happens in the background after the click, and only once per book: unpublishing and republishing does not send them again.

To preview the posters before publishing, or to send them again (for example after a cover change), use the **Launch posters** card on the book's admin page. Books published before this feature have not had their posters sent. Use **Email posters to author** on each one.

Requirements: SMTP must be configured, as for all email. Each email is about 2–3 MB.

### Pending edits

Changes to a live book's content are shown as a diff of live versus proposed values. Approving applies them. Price changes take effect immediately and need no approval.

### Withdrawals (Admin → Withdrawals)

1. Check the author's ledger summary.
2. **Approve** the request.
3. Send the money through the author's chosen method (mobile money or bank).
4. **Mark paid** with the transaction reference.

Rejecting returns the amount to the author's balance.

**Paid an author directly, without a request?** Open the author under Admin → Users and use **Record a payout you've already made**. Enter:
- the amount
- the date
- the method
- the transaction reference

The payout is deducted from the author's balance and shows in their earnings history, and they're notified. You can include earnings still in the 7-day hold if you paid early. You can never record more than the author is owed.

### Payments

- A payment stuck in *pending* or *unknown* can be re-checked with **Re-check**. The cron job also does this automatically.
- Duplicate payments and amount mismatches raise an alert. Refund these manually.

### Other tasks

- **Reviews**: hide reviews that break the guidelines. Ratings are recalculated automatically.
- **Users**: suspend an account with a reason. This signs the user out immediately.
- **Reports**: view monthly sales and commission, and export CSVs of sales, withdrawals, orders and subscribers.
- **Audit log**: every administrative and financial action is recorded with the actor and IP address.

### Sale notifications

When a payment is confirmed, the buyer gets a receipt, each author gets a "You sold a copy" message, and every active admin and super admin gets a "New sale" message with the books, total, commission and a link to the order. Author and admin messages appear in-app and by email. The emails need **Send email copies of notifications** switched on in Admin → Settings and **Email me copies of important notifications** ticked in the person's own Account settings (both are on by default).

## 5. Security practices

- Use a unique, long password for every staff account. Keep the number of `super_admin` accounts small (1–2).
- Remove or downgrade staff accounts as soon as someone leaves.
- Review the audit log weekly.
- Rotate `LIPILA_API_KEY`, storage keys and SMTP passwords if anyone with access leaves.

### Two-step sign-in and buyer watermarks

**Two-step sign-in**
- Staff accounts (admin, super admin and editor) must enter a 6-digit code emailed after their password. Codes expire after 10 minutes and allow 5 attempts.
- Authors and readers can turn it on under **Account settings → Two-step sign-in**.
- **Emergency switch:** if email delivery breaks and staff are locked out, set `TWO_FACTOR_DISABLED=true` in Vercel and redeploy. Remove it once email works again.

**Buyer watermarks**
- The online reader overlays a faint, repeating "Licensed to [buyer name · masked phone or email]" on every page, with a footer line.
- When an author allows downloads, each downloaded PDF is stamped with the same mark: a footer on every page plus a faint diagonal line. The stamped copy is stored per buyer under `stamped/`.
- EPUB downloads are not stamped.
- Watermarks deter sharing and help trace leaks to an account. They do not make copying impossible.

## Meta (Facebook) Pixel

1. In Meta Events Manager, create a dataset (pixel) for www.lembavelle.com and copy its ID (a 15–16 digit number).
2. Paste it into **Admin → Settings → Advertising → Meta (Facebook) Pixel ID** and save. No redeploy is needed; clear the field to switch the pixel off.
3. Visitors see a cookie banner. The pixel loads only for those who press **Accept**; "No thanks" is remembered for 12 months, and the footer's **Cookie settings** link lets anyone change their mind.

Events sent: `PageView`, `ViewContent` (book pages), `AddToCart`, `InitiateCheckout`, `Purchase` and `CompleteRegistration` (reader and author sign-ups, labelled in `content_name`). `Purchase` fires only on the order page after the server has confirmed payment, once per order, with the order reference as `eventID` and the value in ZMW. Library, account, download, notification and reading pages never send page views, and no names, emails or phone numbers are sent to Meta. The Privacy Policy (migration `0011`) describes all of this.
