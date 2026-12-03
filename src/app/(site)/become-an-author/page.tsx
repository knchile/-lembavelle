import { CmsPage, cmsMetadata } from "@/components/layout/cms-page";
import { ButtonLink } from "@/components/ui/button";
import { getSettings } from "@/server/settings";
import { formatMoney } from "@/lib/money";

export const generateMetadata = () => cmsMetadata("become-an-author");
export const revalidate = 300;

export default async function BecomeAuthorPage() {
  const s = await getSettings();
  const authorPct = (10000 - s.commission_bps) / 100;
  return (
    <CmsPage
      slug="become-an-author"
      eyebrow="For writers"
      after={
        <div className="grid gap-8 bg-forest p-8 text-ivory md:grid-cols-[1fr_auto] md:items-center md:p-12">
          <div>
            <p className="font-display text-5xl">{authorPct}%</p>
            <p className="mt-2 text-ivory/75">
              of every confirmed sale goes to you. Minimum withdrawal {formatMoney(s.min_withdrawal_minor)}; earnings become available {s.earnings_hold_days} days after each sale.
            </p>
          </div>
          <ButtonLink href="/register/author" variant="light" size="lg">
            Create your author account
          </ButtonLink>
        </div>
      }
    />
  );
}
