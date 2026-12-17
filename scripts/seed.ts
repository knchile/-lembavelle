/**
 * Seeds reference data only: categories, default settings and CMS pages.
 * It never creates books, users or orders. Safe to run repeatedly.
 */
import { connect } from "./db";
import { PRIVACY_POLICY, TERMS } from "./legal-pages";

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
    body: TERMS,
  },
  {
    slug: "privacy",
    title: "Privacy Policy",
    seo: "How lembavelle. collects, uses and protects personal data.",
    body: PRIVACY_POLICY,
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
