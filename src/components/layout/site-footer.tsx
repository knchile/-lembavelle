import Link from "next/link";
import { getSettings } from "@/server/settings";

const SOCIAL_LABELS: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
};

export async function SiteFooter() {
  const settings = await getSettings();
  const socials = Object.entries(settings.social_links ?? {}).filter(([, url]) => typeof url === "string" && /^https?:\/\//.test(url));
  const year = new Date().getFullYear();
  return (
    <footer className="mt-24 bg-forest text-ivory">
      <div className="container-page grid gap-12 py-16 md:grid-cols-12">
        <div className="md:col-span-4">
          <p className="font-display text-4xl">
            lembavelle<span className="text-sage">.</span>
          </p>
          <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-sage">A world within words</p>
          <p className="mt-6 max-w-sm text-sm leading-relaxed text-ivory/70">
            An independent publishing marketplace inspired by Lemba and Novelle — bringing African voices to readers everywhere.
          </p>
        </div>
        <FooterCol
          title="Explore"
          links={[
            ["/discover", "Discover Books"],
            ["/categories", "Categories"],
            ["/authors", "Authors"],
            ["/reading-room", "The Reading Room"],
          ]}
        />
        <FooterCol
          title="Publish"
          links={[
            ["/become-an-author", "Become an Author"],
            ["/register/author", "Create author account"],
            ["/publishers", "Publishers"],
            ["/dashboard", "Author dashboard"],
          ]}
        />
        <FooterCol
          title="lembavelle."
          links={[
            ["/about", "About lembavelle."],
            ["/contact", "Contact"],
            ["/terms", "Terms and Conditions"],
            ["/privacy", "Privacy Policy"],
          ]}
        />
        <div className="md:col-span-2">
          <p className="eyebrow mb-4 text-sage">Follow</p>
          {socials.length ? (
            <ul className="space-y-2 text-sm">
              {socials.map(([k, url]) => (
                <li key={k}>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="text-ivory/80 hover:text-ivory">
                    {SOCIAL_LABELS[k] ?? k}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ivory/60">
              <a href={`mailto:${settings.contact_email}`} className="hover:text-ivory">
                {settings.contact_email}
              </a>
            </p>
          )}
        </div>
      </div>
      <div className="border-t border-ivory/10">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-ivory/55 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} lembavelle. All rights reserved.</p>
          <p>Made in Zambia · Payments secured by Lipila</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div className="md:col-span-2">
      <p className="eyebrow mb-4 text-sage">{title}</p>
      <ul className="space-y-2.5 text-sm">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-ivory/80 transition-colors hover:text-ivory">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
