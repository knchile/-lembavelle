import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[2px] text-sm font-medium tracking-wide transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest";

const variants = {
  primary: "bg-forest text-ivory hover:bg-forest-800 shadow-sm",
  secondary: "border border-forest text-forest hover:bg-forest hover:text-ivory",
  ghost: "text-forest hover:bg-cream",
  light: "bg-ivory text-forest hover:bg-white",
  outlineLight: "border border-ivory/60 text-ivory hover:bg-ivory hover:text-forest",
  danger: "bg-danger text-white hover:bg-danger/90",
  link: "text-forest underline underline-offset-4 hover:text-forest-700 px-0",
} as const;

const sizes = {
  sm: "h-9 px-3.5 text-[13px]",
  md: "h-11 px-5",
  lg: "h-12 px-7 text-[15px]",
  icon: "h-10 w-10",
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) {
  return cn(base, variants[variant], variant === "link" ? "" : sizes[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}
