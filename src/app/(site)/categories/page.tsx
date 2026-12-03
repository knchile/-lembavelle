import type { Metadata } from "next";
import Link from "next/link";
import { activeCategories } from "@/server/catalog";

export const metadata: Metadata = {
  title: "Categories",
  description: "Explore books by category: fiction, romance, African literature, poetry, business, history, children's books and more.",
  alternates: { canonical: "/categories" },
};
export const revalidate = 300;

export default async function CategoriesPage() {
  const categories = await activeCategories();
  return (
    <div className="container-page py-12 md:py-16">
      <p className="eyebrow mb-3">Explore</p>
      <h1 className="mb-12 text-5xl text-forest md:text-6xl">Categories</h1>
      <ul className="grid gap-px border hairline bg-forest/10 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => (
          <li key={c.id} className="bg-ivory">
            <Link href={`/categories/${c.slug}`} className="group block h-full p-8 transition-colors hover:bg-white">
              <p className="font-display text-3xl text-forest">{c.name}</p>
              {c.description && <p className="mt-2 text-sm text-ink-soft">{c.description}</p>}
              <p className="eyebrow mt-6">
                {c.count} {c.count === 1 ? "title" : "titles"} →
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
