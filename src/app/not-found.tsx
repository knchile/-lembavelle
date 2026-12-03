import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-ivory px-6 text-center">
      <Logo tagline />
      <p className="eyebrow mt-16">Page not found</p>
      <h1 className="mt-4 max-w-xl text-5xl leading-tight text-forest md:text-6xl">This chapter seems to be missing.</h1>
      <p className="mt-4 max-w-md text-ink-soft">The page you were looking for has moved, been unpublished, or never existed.</p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link href="/discover" className="rounded-[2px] bg-forest px-6 py-3 text-sm font-medium text-ivory">Discover books</Link>
        <Link href="/" className="rounded-[2px] border border-forest/30 px-6 py-3 text-sm font-medium text-forest">Back to home</Link>
      </div>
    </main>
  );
}
