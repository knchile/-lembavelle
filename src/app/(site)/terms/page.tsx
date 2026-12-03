import { CmsPage, cmsMetadata } from "@/components/layout/cms-page";

export const generateMetadata = () => cmsMetadata("terms");
export const revalidate = 300;

export default function Page() {
  return <CmsPage slug="terms" eyebrow="Legal" showUpdated />;
}
