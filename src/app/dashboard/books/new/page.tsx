import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { BookForm } from "@/components/books/book-form";

export default async function NewBookPage() {
  const user = await requireUser({ roles: ["author"] });
  const [profile] = await db.select().from(schema.authorProfiles).where(eq(schema.authorProfiles.userId, user.id));
  const categories = await db
    .select({ id: schema.bookCategories.id, name: schema.bookCategories.name })
    .from(schema.bookCategories)
    .where(eq(schema.bookCategories.isActive, true))
    .orderBy(schema.bookCategories.sortOrder);
  return (
    <>
      <PageHeader title="Add a new book" description="Save a draft first — you'll upload your manuscript on the next screen." />
      <BookForm
        categories={categories}
        book={{
          title: "",
          subtitle: null,
          description: "",
          authorName: profile?.displayName ?? user.fullName,
          coverUrl: null,
          categoryId: null,
          genre: null,
          language: "English",
          isbn: null,
          publicationDate: null,
          edition: null,
          publisherName: null,
          pageCount: null,
          keywords: [],
          priceMinor: 0,
          promoPriceMinor: null,
          physicalAvailable: false,
          physicalPriceMinor: null,
          stockQuantity: 0,
          allowDownload: false,
        }}
      />
    </>
  );
}
