"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Plus, ShoppingBag } from "lucide-react";
import { addToCartAction } from "@/actions/cart";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pixelTrack } from "@/lib/meta-pixel";

export function AddToCartButton({
  bookId,
  format = "digital",
  compact,
  quantity,
  className,
  label = "Add to cart",
}: {
  bookId: string;
  format?: "digital" | "physical";
  compact?: boolean;
  quantity?: number;
  className?: string;
  label?: string;
}) {
  const [pending, start] = useTransition();
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onClick = () =>
    start(async () => {
      setError(null);
      const res = await addToCartAction({ bookId, format, quantity });
      if (res.ok) {
        pixelTrack("AddToCart", { content_ids: [bookId], content_type: "product" });
        setAdded(true);
        setTimeout(() => setAdded(false), 2500);
      } else setError(res.error ?? "Could not add to cart.");
    });

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        title={error ?? (added ? "Added to cart" : "Add to cart")}
        aria-label={added ? "Added to cart" : "Add to cart"}
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/25 text-forest transition-colors hover:bg-forest hover:text-ivory disabled:opacity-50",
          added && "bg-forest text-ivory",
          error && "border-danger text-danger",
          className,
        )}
      >
        {added ? <Check size={15} /> : <Plus size={15} />}
      </button>
    );
  }
  return (
    <div className={className}>
      <Button type="button" size="lg" onClick={onClick} disabled={pending} className="w-full">
        {added ? <Check size={17} /> : <ShoppingBag size={17} />}
        {pending ? "Adding…" : added ? "Added to cart" : label}
      </Button>
      {added && (
        <p className="mt-2 text-center text-sm">
          <Link href="/cart" className="text-forest underline underline-offset-4">
            View cart & checkout
          </Link>
        </p>
      )}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
