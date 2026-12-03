import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { ButtonLink } from "@/components/ui/button";
import { ProfileForm } from "./profile-form";

export default async function ProfilePage() {
  const user = await requireUser({ roles: ["author"] });
  const [profile] = await db.select().from(schema.authorProfiles).where(eq(schema.authorProfiles.userId, user.id));
  return (
    <>
      <PageHeader
        title="Public profile"
        description="This is what readers see on your author page."
        actions={
          <ButtonLink href={`/authors/${profile.slug}`} variant="secondary" size="sm" target="_blank">
            View public page
          </ButtonLink>
        }
      />
      <div className="max-w-3xl">
        <ProfileForm profile={profile} />
      </div>
    </>
  );
}
