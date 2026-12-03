import { CmsPage, cmsMetadata } from "@/components/layout/cms-page";
import { ButtonLink } from "@/components/ui/button";

export const generateMetadata = () => cmsMetadata("about");
export const revalidate = 300;

export default function AboutPage() {
  return (
    <CmsPage
      slug="about"
      eyebrow="Our story"
      after={
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/discover">Explore books</ButtonLink>
          <ButtonLink href="/become-an-author" variant="secondary">
            Publish with us
          </ButtonLink>
        </div>
      }
    />
  );
}
