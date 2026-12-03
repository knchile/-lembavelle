import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { deleteBannerAction, saveBannerAction } from "@/actions/admin";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { ImageUpload } from "@/components/forms/uploads";
import { Checkbox, Input } from "@/components/ui/input";
import { Card } from "@/components/ui/misc";
import { requireAdmin } from "../guard";

type Banner = typeof schema.homepageBanners.$inferSelect;

function BannerForm({ banner, index }: { banner?: Banner; index: number }) {
  return (
    <ActionForm action={saveBannerAction} resetOnSuccess={!banner} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={banner?.id ?? ""} />
      <label className="text-xs">Eyebrow<Input name="eyebrow" defaultValue={banner?.eyebrow ?? ""} className="mt-1 h-10" placeholder="e.g. Limited offer" /></label>
      <label className="text-xs">Title<Input name="title" required defaultValue={banner?.title ?? ""} className="mt-1 h-10" /></label>
      <label className="text-xs sm:col-span-2">Body<Input name="body" defaultValue={banner?.body ?? ""} className="mt-1 h-10" /></label>
      <label className="text-xs">Button label<Input name="ctaLabel" defaultValue={banner?.ctaLabel ?? ""} className="mt-1 h-10" /></label>
      <label className="text-xs">Button link<Input name="ctaHref" defaultValue={banner?.ctaHref ?? ""} className="mt-1 h-10" placeholder="/discover?sort=bestselling" /></label>
      <label className="text-xs">Order<Input name="sortOrder" type="number" defaultValue={banner?.sortOrder ?? index} className="mt-1 h-10" /></label>
      <Checkbox name="isActive" defaultChecked={banner?.isActive ?? true} label="Active" className="self-end pb-2.5" />
      <div className="sm:col-span-2">
        <p className="mb-1 text-xs">Background image (optional)</p>
        <ImageUpload name="imageUrl" purpose="banner" aspect="wide" defaultValue={banner?.imageUrl} />
      </div>
      <div className="sm:col-span-2"><SubmitButton size="sm">{banner ? "Save banner" : "Add banner"}</SubmitButton></div>
    </ActionForm>
  );
}

export default async function AdminContent() {
  await requireAdmin();
  const banners = await db.select().from(schema.homepageBanners).orderBy(asc(schema.homepageBanners.sortOrder));
  return (
    <>
      <PageHeader title="Homepage banners" description="Promotional banners appear below the hero. Up to two active banners are shown. Featured books and authors are managed from their own pages." />
      <Card className="mb-8 p-6">
        <h2 className="mb-4 text-xl text-forest">New banner</h2>
        <BannerForm index={banners.length} />
      </Card>
      <div className="space-y-4">
        {banners.map((b, i) => (
          <Card key={b.id} className="p-6">
            <BannerForm banner={b} index={i} />
            <form action={deleteBannerAction} className="mt-3 text-right">
              <input type="hidden" name="id" value={b.id} />
              <SubmitButton size="sm" variant="link" confirm="Delete this banner?">Delete</SubmitButton>
            </form>
          </Card>
        ))}
      </div>
    </>
  );
}
