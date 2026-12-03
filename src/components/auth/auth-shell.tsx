import type { ReactNode } from "react";

export function AuthShell({ eyebrow, title, intro, children, aside }: { eyebrow: string; title: string; intro?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="container-page grid gap-12 py-12 md:py-20 lg:grid-cols-12">
      <div className="lg:col-span-5 lg:pr-10">
        <p className="eyebrow mb-3">{eyebrow}</p>
        <h1 className="text-4xl leading-tight text-forest md:text-5xl">{title}</h1>
        {intro && <div className="mt-4 text-[15px] leading-relaxed text-ink-soft">{intro}</div>}
        {aside && <div className="mt-10 hidden lg:block">{aside}</div>}
      </div>
      <div className="lg:col-span-6 lg:col-start-7">
        <div className="border hairline bg-white p-6 sm:p-10">{children}</div>
      </div>
    </div>
  );
}
