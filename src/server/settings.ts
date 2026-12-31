import "server-only";
import { eq } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";

/** Typed platform settings stored in `platform_settings`. */
export type Settings = {
  commission_bps: number;
  min_withdrawal_minor: number;
  earnings_hold_days: number;
  download_limit: number;
  payment_methods: string[];
  email_notifications_enabled: boolean;
  site_announcement: string;
  social_links: Record<string, string>;
  contact_email: string;
  /** Meta (Facebook) Pixel ID. Empty = pixel off. Public value, not a secret. */
  meta_pixel_id: string;
};

export const SETTING_DEFAULTS: Settings = {
  /** Platform commission in basis points (2000 = 20%; author receives 80%). */
  commission_bps: 2000,
  /** Minimum withdrawal in minor units (K100.00). */
  min_withdrawal_minor: 10000,
  /** Days before a confirmed sale's earnings become withdrawable. */
  earnings_hold_days: 7,
  /** Max downloads per purchased title. */
  download_limit: 5,
  /** Enabled payment channels (must also be enabled on your Lipila account). */
  payment_methods: ["mobile_money", "card"],
  /** Send email copies of in-app notifications. */
  email_notifications_enabled: true,
  site_announcement: "",
  social_links: {
    facebook: "",
    instagram: "",
    x: "",
    linkedin: "",
    tiktok: "",
  },
  contact_email: "knchile@gmail.com",
  meta_pixel_id: "",
};
export type SettingKey = keyof Settings;

export async function getSettings(tx?: Tx): Promise<Settings> {
  const rows = await (tx ?? db).select().from(schema.platformSettings);
  const out = { ...SETTING_DEFAULTS } as Settings;
  for (const row of rows) {
    if (row.key in SETTING_DEFAULTS) (out as Record<string, unknown>)[row.key] = row.value;
  }
  return out;
}

export async function getSetting<K extends SettingKey>(key: K, tx?: Tx): Promise<Settings[K]> {
  const rows = await (tx ?? db)
    .select()
    .from(schema.platformSettings)
    .where(eq(schema.platformSettings.key, key))
    .limit(1);
  return (rows[0]?.value as Settings[K]) ?? (SETTING_DEFAULTS[key] as Settings[K]);
}

export async function setSetting<K extends SettingKey>(key: K, value: Settings[K], actorId: string) {
  await db
    .insert(schema.platformSettings)
    .values({ key, value, updatedBy: actorId })
    .onConflictDoUpdate({
      target: schema.platformSettings.key,
      set: { value, updatedBy: actorId, updatedAt: new Date() },
    });
}
