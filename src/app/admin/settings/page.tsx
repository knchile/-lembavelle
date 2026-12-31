import { getSettings } from "@/server/settings";
import { saveSettingsAction } from "@/actions/admin";
import { isLipilaConfigured, lipilaConfig } from "@/server/payments/lipila";
import { imageStorageDriver, privateStorageDriver } from "@/server/storage";
import { isEmailConfigured } from "@/server/email";
import { env } from "@/lib/env";
import { minorToDecimalString } from "@/lib/money";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Checkbox, Field, Input } from "@/components/ui/input";
import { Badge, Card } from "@/components/ui/misc";
import { requireAdmin } from "../guard";

function Status({ ok, label }: { ok: boolean; label?: string }) {
  return <Badge tone={ok ? "success" : "danger"}>{label ?? (ok ? "configured" : "missing")}</Badge>;
}

export default async function AdminSettings() {
  await requireAdmin();
  const s = await getSettings();
  const lipila = lipilaConfig();
  const privateDriver = privateStorageDriver();
  const imageDriver = imageStorageDriver();
  const webhookUrl = `${env.appUrl}/api/webhooks/lipila`;

  return (
    <>
      <PageHeader title="Settings" description="Platform rules for commission, payouts, downloads and site content. Secrets are configured as environment variables and are never shown here." />

      <Card className="mb-8 p-6">
        <h2 className="mb-4 text-2xl text-forest">Integration status</h2>
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3"><dt>Lipila API key</dt><dd><Status ok={isLipilaConfigured()} /></dd></div>
          <div className="flex items-center justify-between gap-3"><dt>Lipila environment</dt><dd><Badge tone={lipila.environment === "production" ? "forest" : "warning"}>{lipila.environment}</Badge></dd></div>
          <div className="flex items-center justify-between gap-3"><dt>Lipila API base</dt><dd className="font-mono text-xs">{lipila.baseUrl}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt>Webhook signing secret</dt><dd><Status ok={Boolean(lipila.webhookSecret)} label={lipila.webhookSecret ? "configured" : "not set (status re-verified via API)"} /></dd></div>
          <div className="sm:col-span-2"><dt>Callback / webhook URL to register with Lipila</dt><dd className="mt-1 break-all font-mono text-xs">{webhookUrl}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt>Private book storage</dt><dd><Status ok={privateDriver === "s3" || privateDriver === "blob"} label={privateDriver === "s3" ? "S3 / R2" : privateDriver === "blob" ? "Vercel Blob (private)" : privateDriver === "local" ? "local disk (dev only)" : "missing"} /></dd></div>
          <div className="flex items-center justify-between gap-3"><dt>Image storage</dt><dd><Status ok={imageDriver === "cloudinary" || imageDriver === "blob"} label={imageDriver === "cloudinary" ? "Cloudinary" : imageDriver === "blob" ? "Vercel Blob" : imageDriver === "local" ? "local disk (dev only)" : "missing"} /></dd></div>
          <div className="flex items-center justify-between gap-3"><dt>Email (SMTP)</dt><dd><Status ok={isEmailConfigured()} label={isEmailConfigured() ? "configured" : "not set (emails logged only)"} /></dd></div>
          <div className="flex items-center justify-between gap-3"><dt>Reconciliation cron secret</dt><dd><Status ok={Boolean(process.env.CRON_SECRET)} /></dd></div>
          <div className="flex items-center justify-between gap-3"><dt>Site URL</dt><dd className="font-mono text-xs">{env.appUrl}</dd></div>
        </dl>
      </Card>

      <ActionForm action={saveSettingsAction} className="space-y-8">
        <Card className="p-6">
          <h2 className="mb-1 text-2xl text-forest">Revenue & payouts</h2>
          <p className="mb-5 text-sm text-ink-soft">Changes apply to future sales only. Each sale stores the commission rate used at the time.</p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Platform commission (%)" htmlFor="commission_pct" hint={`Authors receive ${100 - s.commission_bps / 100}%.`}>
              <Input id="commission_pct" name="commission_pct" type="number" step="0.01" min={0} max={90} defaultValue={s.commission_bps / 100} required />
            </Field>
            <Field label="Minimum withdrawal (ZMW)" htmlFor="min_withdrawal">
              <Input id="min_withdrawal" name="min_withdrawal" inputMode="decimal" defaultValue={minorToDecimalString(s.min_withdrawal_minor)} required />
            </Field>
            <Field label="Earnings holding period (days)" htmlFor="earnings_hold_days" hint="Before sales become withdrawable.">
              <Input id="earnings_hold_days" name="earnings_hold_days" type="number" min={0} max={90} defaultValue={s.earnings_hold_days} required />
            </Field>
            <Field label="Downloads per purchase" htmlFor="download_limit" hint="0 disables downloads.">
              <Input id="download_limit" name="download_limit" type="number" min={0} max={100} defaultValue={s.download_limit} required />
            </Field>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="mb-4 text-2xl text-forest">Checkout & notifications</h2>
          <div className="space-y-3">
            <p className="text-[13px] font-medium">Payment methods offered at checkout</p>
            <Checkbox name="payment_methods" value="mobile_money" defaultChecked={s.payment_methods.includes("mobile_money")} label="Mobile money (MTN, Airtel, Zamtel)" />
            <Checkbox name="payment_methods" value="card" defaultChecked={s.payment_methods.includes("card")} label="Visa / Mastercard" />
            <p className="pt-3 text-[13px] font-medium">Email</p>
            <Checkbox name="email_notifications_enabled" defaultChecked={s.email_notifications_enabled} label="Send email copies of notifications (requires SMTP)" />
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="mb-4 text-2xl text-forest">Site</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Announcement bar" htmlFor="site_announcement" hint="Leave blank to hide." className="sm:col-span-2">
              <Input id="site_announcement" name="site_announcement" maxLength={200} defaultValue={s.site_announcement} />
            </Field>
            <Field label="Public contact email" htmlFor="contact_email">
              <Input id="contact_email" name="contact_email" type="email" defaultValue={s.contact_email} required />
            </Field>
            {["facebook", "instagram", "x", "linkedin", "tiktok"].map((k) => (
              <Field key={k} label={`${k === "x" ? "X (Twitter)" : k[0].toUpperCase() + k.slice(1)} URL`} htmlFor={`social_${k}`}>
                <Input id={`social_${k}`} name={`social_${k}`} type="url" placeholder="https://" defaultValue={s.social_links[k] ?? ""} />
              </Field>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="mb-1 text-2xl text-forest">Advertising</h2>
          <p className="mb-4 text-sm text-ink-soft">
            Measures Facebook and Instagram ads. Visitors see a cookie banner and the pixel only runs for those who accept.
            Tracked events: page views, book views, add to cart, checkout, confirmed purchases and sign-ups. Library, account and reading pages are never tracked.
          </p>
          <Field label="Meta (Facebook) Pixel ID" htmlFor="meta_pixel_id" hint="From Meta Events Manager → Data sources. Leave blank to switch the pixel off.">
            <Input id="meta_pixel_id" name="meta_pixel_id" inputMode="numeric" placeholder="e.g. 123456789012345" defaultValue={s.meta_pixel_id} maxLength={24} />
          </Field>
        </Card>
        <SubmitButton>Save settings</SubmitButton>
      </ActionForm>
    </>
  );
}
