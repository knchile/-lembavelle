import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { CampaignCapture } from "@/components/layout/campaign-capture";
import { getSetting } from "@/server/settings";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const announcement = await getSetting("site_announcement");
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      {announcement && (
        <div className="bg-forest px-4 py-2 text-center text-xs tracking-wide text-ivory">{announcement}</div>
      )}
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      <CampaignCapture />
    </>
  );
}
