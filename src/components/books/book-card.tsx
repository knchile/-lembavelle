import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { cn, truncate } from "@/lib/utils";
import { Stars } from "@/components/ui/misc";
import { BookCover } from "./book-cover";
import { AddToCartButton } from "./add-to-cart-button";

export type BookCardData = {
  id: string;
  slug: string;
  title: string;
  authorName: string;
  coverUrl: string | null;
  genre: string | null;
  categoryName?: string | null;
  description: string;
  priceMinor: number;
  promoPriceMinor: number | null;
  currency: string;
  ratingAverage: number; // x100
  ratingCount: number;
};

export function Price({ priceMinor, promoPriceMinor, currency, className }: { priceMinor: number; promoPriceMinor: number | null; currency: string; className?: string }) {
  if (promoPriceMinor !== null && promoPriceMinor < priceMinor) {
    return (
      <span className={cn("inline-flex items-baseline gap-2", className)}>
        <span className="font-semibold text-forest">{formatMoney(promoPriceMinor, currency)}</span>
        <s className="text-xs text-sage-dark">{formatMoney(priceMinor, currency)}</s>
      </span>
    );
  }
  return <span className={cn("font-semibold text-forest", className)}>{priceMinor === 0 ? "Free" : formatMoney(priceMinor, currency)}</span>;
}

export function BookCard({ book, variant = "default", showActions = true }: { book: BookCardData; variant?: "default" | "detailed"; showActions?: boolean }) {
  return (
    <article className="group flex min-w-0 flex-col">
      <Link href={`/books/${book.slug}`} className="block transition-transform duration-500 group-hover:-translate-y-1">
        <BookCover title={book.title} author={book.authorName} coverUrl={book.coverUrl} />
      </Link>
      <div className="mt-4 flex flex-1 flex-col">
        {(book.genre || book.categoryName) && <p className="eyebrow mb-1.5 text-[10px]">{book.genre || book.categoryName}</p>}
        <h3 className="line-clamp-2 font-display text-xl leading-snug text-charcoal">
          <Link href={`/books/${book.slug}`} className="hover:text-forest">
            {book.title}
          </Link>
        </h3>
        <p className="mt-0.5 truncate text-sm text-ink-soft">{book.authorName}</p>
        {book.ratingCount > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-soft">
            <Stars value={book.ratingAverage / 100} size={12} /> ({book.ratingCount})
          </div>
        )}
        {variant === "detailed" && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-soft">{truncate(book.description.replace(/[#*_>]/g, ""), 120)}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <Price priceMinor={book.priceMinor} promoPriceMinor={book.promoPriceMinor} currency={book.currency} className="text-sm" />
          {showActions && (
            <div className="flex items-center gap-1">
              <Link href={`/books/${book.slug}`} className="hidden px-2 py-1 text-xs font-medium text-forest underline-offset-4 hover:underline sm:inline">
                View
              </Link>
              <AddToCartButton bookId={book.id} compact />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function BookGrid({ books, variant, className }: { books: BookCardData[]; variant?: "default" | "detailed"; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5", className)}>
      {books.map((b) => (
        <BookCard key={b.id} book={b} variant={variant} />
      ))}
    </div>
  );
}
