import Link from "next/link";
import { Bell, Search, ShoppingBag, User } from "lucide-react";
import { getCurrentUser, isAdminRole, isStaffRole } from "@/server/auth";
import { cartCount } from "@/server/cart";
import { unreadCount } from "@/server/notifications";
import { Logo } from "@/components/ui/logo";
import { MobileNav } from "./mobile-nav";
import { signOutAction } from "@/actions/auth";

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/discover", label: "Books" },
  { href: "/audiobooks", label: "Audiobooks" },
  { href: "/categories", label: "Categories" },
  { href: "/authors", label: "Authors" },
  { href: "/publishers", label: "Publishers" },
  { href: "/reading-room", label: "The Reading Room" },
  { href: "/about", label: "About Us" },
  { href: "/become-an-author", label: "Become an Author" },
];

/** The desktop bar is narrow: Home is the logo, and About Us is in the footer. */
const DESKTOP_LINKS = NAV_LINKS.filter((l) => l.href !== "/" && l.href !== "/about");

export async function SiteHeader() {
  const user = await getCurrentUser();
  const [count, unread] = await Promise.all([cartCount(), user ? unreadCount(user.id) : Promise.resolve(0)]);

  const accountLinks = user
    ? [
        ...(user.role === "author" ? [{ href: "/dashboard", label: "Author dashboard" }] : []),
        ...(isStaffRole(user.role) ? [{ href: "/admin", label: isAdminRole(user.role) ? "Administration" : "Editorial" }] : []),
        { href: "/library", label: "My library" },
        { href: "/account/orders", label: "Orders" },
        { href: "/notifications", label: `Notifications${unread ? ` (${unread})` : ""}` },
        { href: "/account", label: "Account settings" },
      ]
    : [];

  return (
    <header className="sticky top-0 z-40 border-b hairline bg-ivory/90 backdrop-blur supports-[backdrop-filter]:bg-ivory/80">
      <div className="container-page flex h-[72px] items-center gap-4">
        <MobileNav links={NAV_LINKS} accountLinks={accountLinks} signedIn={Boolean(user)} />
        <Logo />
        <nav aria-label="Primary" className="ml-4 hidden items-center gap-3 xl:flex 2xl:gap-4">
          {DESKTOP_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="whitespace-nowrap text-[13px] tracking-wide text-ink-soft transition-colors hover:text-forest">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <form action="/discover" role="search" className="relative hidden md:block">
            <label htmlFor="site-search" className="sr-only">
              Search books and authors
            </label>
            <input
              id="site-search"
              name="q"
              type="search"
              placeholder="Search books, authors…"
              className="h-10 w-44 rounded-full border border-forest/15 bg-white/70 pl-9 pr-3 text-sm placeholder:text-sage-dark focus:w-56 focus:border-forest focus:outline-none xl:w-36 2xl:w-40"
              style={{ transition: "width .3s ease" }}
            />
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sage-dark" />
          </form>
          <Link href="/discover" className="inline-flex h-10 w-10 items-center justify-center text-forest md:hidden" aria-label="Search">
            <Search size={19} />
          </Link>
          {user && (
            <Link href="/notifications" className="relative hidden h-10 w-10 items-center justify-center text-forest sm:inline-flex" aria-label={`Notifications (${unread} unread)`}>
              <Bell size={19} />
              {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-danger" />}
            </Link>
          )}
          <Link href="/cart" className="relative inline-flex h-10 w-10 items-center justify-center text-forest" aria-label={`Cart (${count} items)`}>
            <ShoppingBag size={19} />
            {count > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-forest px-1 text-[10px] font-semibold text-ivory">
                {count}
              </span>
            )}
          </Link>
          {user ? (
            <details className="group relative hidden sm:block">
              <summary className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-full pl-1 pr-3 text-sm text-forest hover:bg-cream [&::-webkit-details-marker]:hidden">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest font-display text-base text-ivory">
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-28 truncate lg:inline">{user.fullName.split(" ")[0]}</span>
              </summary>
              <div className="absolute right-0 mt-2 w-56 border hairline bg-white py-2 shadow-lg">
                <p className="truncate px-4 pb-2 text-xs text-ink-soft">{user.email}</p>
                {accountLinks.map((l) => (
                  <Link key={l.href} href={l.href} className="block px-4 py-2 text-sm hover:bg-cream">
                    {l.label}
                  </Link>
                ))}
                <form action={signOutAction} className="mt-1 border-t hairline pt-1">
                  <button className="block w-full px-4 py-2 text-left text-sm text-danger hover:bg-cream">Sign out</button>
                </form>
              </div>
            </details>
          ) : (
            <Link href="/sign-in" className="hidden h-10 items-center gap-2 whitespace-nowrap px-3 text-sm font-medium text-forest hover:underline sm:inline-flex">
              <User size={17} /> Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
