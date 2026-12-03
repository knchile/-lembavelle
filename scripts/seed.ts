/**
 * Seeds reference data only: categories, default settings and CMS pages.
 * It never creates books, users or orders. Safe to run repeatedly.
 */
import { connect } from "./db";

const CATEGORIES = [
  ["Fiction", "Novels and novellas that imagine other lives."],
  ["Romance", "Love stories in every shade."],
  ["African Literature", "Voices, histories and futures from across the continent."],
  ["Poetry", "Collections and chapbooks."],
  ["Personal Development", "Growth, habits and purpose."],
  ["Business and Entrepreneurship", "Building ventures and careers."],
  ["Education", "Learning resources and study guides."],
  ["History", "The past, retold and re-examined."],
  ["Religion and Spirituality", "Faith, belief and reflection."],
  ["Children's Books", "Stories for young readers."],
  ["Biography and Autobiography", "Real lives, remarkable journeys."],
  ["Mystery and Thriller", "Suspense, crime and intrigue."],
  ["Science Fiction", "Tomorrow's worlds, today."],
  ["Short Stories", "Brief fiction with lasting power."],
];

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const PAGES: { slug: string; title: string; seo: string; body: string }[] = [
  {
    slug: "about",
    title: "About lembavelle.",
    seo: "lembavelle. is an independent publishing marketplace for African authors and readers everywhere.",
    body: `## A world within words

lembavelle. takes its name from two ideas: *Lemba*, a root of belonging and heritage, and *Novelle*, the new story. We are an independent publishing marketplace built in Zambia for African authors and for readers everywhere.

## What we believe

Every story deserves to be read. Too many brilliant manuscripts never reach readers because traditional publishing is slow, distant and expensive. lembavelle. gives authors a professional storefront, fair royalties and payment methods their readers already use — including mobile money.

## How it works

- **Authors** register, build a profile and submit books for editorial review.
- **Our editors** review each submission before it goes live, protecting quality and trust.
- **Readers** discover, purchase and read online — on any device — or download where the author permits.
- **Authors earn** a transparent share of every confirmed sale, recorded in a ledger they can see.`,
  },
  {
    slug: "become-an-author",
    title: "Publish with lembavelle.",
    seo: "Publish your book on lembavelle., reach readers across Zambia and Africa, and earn from every sale.",
    body: `## Your book, beautifully presented

Create a free author account, upload your EPUB or PDF, design your book page and set your price. Our editorial team reviews every submission so that readers can buy with confidence.

## Fair, transparent earnings

You keep the majority of every sale. Each confirmed purchase is recorded in your earnings ledger with the order reference, the gross amount, the platform commission and your share. Withdraw your available balance to mobile money or a bank account.

## What you need

1. A finished manuscript in EPUB or PDF format.
2. A cover image (JPG, PNG or WebP, ideally 1600 × 2400 px).
3. A compelling description and the right category.
4. Optional: an ISBN and a sample chapter for readers to preview.`,
  },
  {
    slug: "terms",
    title: "Terms and Conditions",
    seo: "The terms that govern use of lembavelle.",
    body: `*These terms are a starting template and must be reviewed by a qualified legal professional before launch.*

## 1. Accounts
You are responsible for the security of your account and for all activity under it. You must provide accurate information.

## 2. Purchases
Digital books are licensed to you for personal, non-commercial use. You may not redistribute, resell or share purchased files. Prices are shown in Zambian Kwacha (ZMW) unless stated otherwise.

## 3. Authors
Authors warrant that they own or control all rights in the works they publish and grant lembavelle. a non-exclusive licence to market, distribute and sell them. Commission rates are displayed in the author dashboard and may change with notice.

## 4. Content
We may remove content that infringes rights, is unlawful or breaches our content guidelines.

## 5. Refunds
Because digital content is delivered immediately, purchases are generally non-refundable except where required by law or where a file is defective.

## 6. Liability
The platform is provided "as is" to the extent permitted by law.

## 7. Governing law
These terms are governed by the laws of the Republic of Zambia.`,
  },
  {
    slug: "privacy",
    title: "Privacy Policy",
    seo: "How lembavelle. collects, uses and protects personal data.",
    body: `*This policy is a starting template and must be reviewed for compliance with the Zambia Data Protection Act No. 3 of 2021 before launch.*

## What we collect
Account details (name, email, phone, country), purchase history, reading progress and payment references. We do not store mobile money PINs or card numbers; payments are processed by our payment partner, Lipila.

## How we use it
To provide your library, process payments, pay authors, prevent fraud and — with your consent — send newsletters.

## Sharing
We share the minimum data needed with service providers (payment processing, email delivery, file storage). Authors see aggregate sales but never your contact details.

## Your rights
You may request access to, correction of or deletion of your personal data by contacting us.`,
  },
  {
    slug: "publishers",
    title: "Publishers",
    seo: "Partner with lembavelle. as a publisher or literary organisation.",
    body: `## Bring your catalogue to new readers

Publisher accounts — managing several authors and titles from one dashboard — are coming soon. In the meantime, publishers and literary organisations can work with us directly to list their catalogue.

## Partnership opportunities

- Catalogue distribution with mobile money checkout
- Institutional and bulk sales to schools and libraries
- Featured campaigns in *The Reading Room*

Use the contact form and choose "Publisher partnership" — our team will respond within two working days.`,
  },
];

async function main() {
  const { client, db, schema } = connect();
  for (const [i, [name, description]] of CATEGORIES.entries()) {
    await db
      .insert(schema.bookCategories)
      .values({ name, slug: slug(name), description, sortOrder: i })
      .onConflictDoNothing();
  }
  for (const p of PAGES) {
    await db
      .insert(schema.sitePages)
      .values({ slug: p.slug, title: p.title, body: p.body, seoDescription: p.seo })
      .onConflictDoNothing();
  }
  console.log(`Seeded ${CATEGORIES.length} categories and ${PAGES.length} pages.`);
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
