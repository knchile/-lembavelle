import type { Metadata } from "next";
import { publishedAuthors } from "@/server/catalog";
import { AuthorCard } from "@/components/layout/cards";
import { EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = {
  title: "Authors",
  description: "Meet the independent African authors publishing on lembavelle.",
  alternates: { canonical: "/authors" },
};

export default async function AuthorsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const authors = await publishedAuthors(q);
  return (
    <div className="container-page py-12 md:py-16">
      <div className="mb-12 flex flex-wrap items-end justify-between gap-6 border-b hairline pb-8">
        <div>
          <p className="eyebrow mb-3">The voices</p>
          <h1 className="text-5xl text-forest md:text-6xl">Our authors</h1>
        </div>
        <form className="w-full max-w-xs" role="search">
          <Input name="q" type="search" placeholder="Search authors" defaultValue={q} aria-label="Search authors" />
        </form>
      </div>
      {authors.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {authors.map((a) => (
            <AuthorCard key={a.userId} author={a} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={q ? "No authors match your search." : "Our first authors are on their way."}
          body="Authors appear here once their first book is published."
          action={<ButtonLink href="/register/author">Become an author</ButtonLink>}
        />
      )}
    </div>
  );
}
