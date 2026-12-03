import { CmsPage, cmsMetadata } from "@/components/layout/cms-page";

export const generateMetadata = () => cmsMetadata("privacy");

export default function Page() {
  return <CmsPage slug="privacy" eyebrow="Legal" showUpdated />;
}
