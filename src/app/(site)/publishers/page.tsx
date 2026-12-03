import { CmsPage, cmsMetadata } from "@/components/layout/cms-page";
import { ButtonLink } from "@/components/ui/button";

export const generateMetadata = () => cmsMetadata("publishers");
export const revalidate = 300;

export default function PublishersPage() {
  return <CmsPage slug="publishers" eyebrow="Partnerships" after={<ButtonLink href="/contact?topic=publisher">Contact our partnerships team</ButtonLink>} />;
}
