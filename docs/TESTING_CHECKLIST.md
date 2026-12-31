# Testing checklist

## Automated

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

```bash
npm run build
```

`npm test` runs 48 unit tests:
- money parsing and formatting
- the 80/20 revenue split, which always sums to the gross and rounds in the author's favour
- Zambian number normalisation and operator detection
- Lipila status mapping and amount conversion
- **webhook signature verification**: valid signatures, rotated keys, tampered bodies, replays, missing secret
- **Markdown XSS sanitisation**

## Manual (run in sandbox before launch, then a smoke test in production)

### Public site
- [ ] Home, Discover (search, filters, sort, pagination), Categories, Authors, Publishers, About, Become an Author, Reading Room, Contact, Terms and Privacy load on mobile (≈390px) and desktop.
- [ ] Bestsellers reflect actual sales. Featured books and authors match the admin flags.
- [ ] Newsletter signup works, and a duplicate email shows a friendly message.
- [ ] `/sitemap.xml` and `/robots.txt` are correct. A book page has a canonical URL, Open Graph tags and `Book` JSON-LD.

### Accounts and security
- [ ] Reader and author registration send a verification email. The link verifies the account and an expired or used link is rejected.
- [ ] Password reset works. Old sessions are invalidated.
- [ ] Repeated wrong passwords are rate-limited.
- [ ] Anonymous users visiting `/admin`, `/dashboard` or `/library` are redirected to sign-in. An author visiting `/admin` is refused. A reader visiting `/dashboard` is refused.
- [ ] An author cannot open another author's book (`/dashboard/books/<other id>` → 404) or see their earnings.
- [ ] Editors cannot see Users, Orders, Payments, Withdrawals or Settings.
- [ ] A suspended user is signed out and cannot sign in.

### Author flow
- [ ] Create a draft, upload the cover, EPUB or PDF, and preview. Wrong file types or renamed files are rejected.
- [ ] Submitting without a cover, category, manuscript or an 80+ character description lists what is missing.
- [ ] Withdrawing a submission works.
- [ ] After approval, edit the title of the live book: the change is staged as pending and the store still shows the old title. Admin approval applies it.
- [ ] Changing the price of a live book applies immediately.

### Admin moderation
- [ ] Approve & publish: the book appears in the store, and the author and followers are notified.
- [ ] Reject with a reason: the author sees the reason.
- [ ] Submit a draft for an author: it needs a file, category and confirmation, then shows Publish now. The author is notified.
- [ ] Feature, bestseller, unpublish and republish work. Existing buyers keep access after unpublishing.
- [ ] Every action appears in the audit log.

### Checkout and payments (Lipila sandbox)
- [ ] Guest checkout and registered checkout both work. The cart persists across sign-in (guest cart merges).
- [ ] Mobile money `0977000001` → order becomes **paid**, the book is in the library, and the earnings row shows the 80/20 split.
- [ ] `0977000002` → order **failed**, and retrying with another number works.
- [ ] `0977000003` → stays pending, and the status page keeps polling. Closing the tab does not lose the payment, because cron reconciles it.
- [ ] Card payment redirects to Lipila and returns to the order status page.
- [ ] Without `LIPILA_API_KEY`, checkout creates the order but **refuses** payment. Nothing is marked paid.
- [ ] Posting a forged webhook (wrong or missing signature, with a secret configured) → 401, and nothing changes.
- [ ] Replaying the same signed webhook → processed once.
- [ ] Changing a price in the browser's dev tools has no effect, because the server recalculates it.

### Library and reader
- [ ] Only purchased books open. `/read/<unpurchased id>` redirects to the library, and `/api/library/<id>/access` → 403.
- [ ] EPUB reader: font size, themes, table of contents, bookmarks, and resuming at the last position on another device.
- [ ] PDF reader: zoom, page navigation, outline.
- [ ] Signed file links expire after about 2 minutes and fail for another user or another site (hotlinking).
- [ ] Download counts down and stops at the limit. Books with downloads disabled show no download button.
- [ ] The receipt email has a "Download" button per title. Opening the link does not use a download; pressing the button does. The link stops after 3 downloads and after 7 days.
- [ ] An expired link offers "Email me a new link", which only emails the purchase address and can be used once per 10 minutes.
- [ ] Guest purchases appear in the library after the buyer registers and verifies the same email.

### Reviews
- [ ] Only buyers can review, once per book (editing updates it). Hiding a review in admin updates the rating.

### Earnings and withdrawals
- [ ] Earnings move from *pending* to *available* after the holding period.
- [ ] A withdrawal below the minimum or above the available balance is refused. Two simultaneous requests cannot overdraw.
- [ ] Admin approve → mark paid with a reference → the author is notified. Rejecting returns the balance.

### Reports and exports
- [ ] Monthly report totals match the sum of earnings rows.
- [ ] CSV exports open correctly in Excel, and cells starting with `=` are neutralised.
