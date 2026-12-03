import type { ReactNode } from "react";
import { SiteHeader } from "./site-header";
import { SideNav } from "./side-nav";

export function DashboardShell({ title, links, children }: { title: string; links: { href: string; label: string; badge?: number }[]; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <div className="container-page grid gap-8 py-8 lg:grid-cols-[220px_1fr] lg:py-12">
        <aside>
          <p className="eyebrow mb-4 hidden lg:block">{title}</p>
          <SideNav links={links} />
        </aside>
        <main id="main" className="min-w-0">
          {children}
        </main>
      </div>
    </>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b hairline pb-6">
      <div>
        <h1 className="text-4xl text-forest md:text-[2.75rem]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-ink-soft">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
