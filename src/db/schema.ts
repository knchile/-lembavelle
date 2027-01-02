/**
 * lembavelle. database schema (PostgreSQL / Drizzle ORM)
 *
 * Money convention: every monetary amount is stored as an integer number of
 * minor units (ngwee for ZMW) in a `bigint` column, alongside a currency code.
 * No floating-point arithmetic is ever used for balances.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const userRole = pgEnum("user_role", [
  "super_admin",
  "admin",
  "editor",
  "author",
  "reader",
]);

export const userStatus = pgEnum("user_status", ["active", "suspended"]);

export const bookStatus = pgEnum("book_status", [
  "draft",
  "submitted",
  "under_review",
  "approved",
  "published",
  "rejected",
  "unpublished",
]);

export const bookFileKind = pgEnum("book_file_kind", ["epub", "pdf", "sample"]);

export const itemFormat = pgEnum("item_format", ["digital", "physical"]);

export const orderStatus = pgEnum("order_status", [
  "pending",
  "awaiting_payment",
  "paid",
  "failed",
  "cancelled",
  "refunded",
]);

export const paymentStatus = pgEnum("payment_status", [
  "initiated",
  "pending",
  "successful",
  "failed",
  "cancelled",
  "unknown",
]);

export const paymentMethod = pgEnum("payment_method", ["mobile_money", "card"]);

export const fulfillmentStatus = pgEnum("fulfillment_status", [
  "not_required",
  "pending",
  "shipped",
  "delivered",
]);

export const withdrawalStatus = pgEnum("withdrawal_status", [
  "requested",
  "approved",
  "rejected",
  "paid",
]);

export const articleStatus = pgEnum("article_status", ["draft", "published", "archived"]);

export const reviewStatus = pgEnum("review_status", ["visible", "hidden"]);

export const tokenPurpose = pgEnum("token_purpose", ["email_verification", "password_reset"]);

// ---------------------------------------------------------------------------
// Identity & access
// ---------------------------------------------------------------------------

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 320 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    phone: varchar("phone", { length: 32 }),
    country: varchar("country", { length: 2 }).notNull().default("ZM"),
    role: userRole("role").notNull().default("reader"),
    status: userStatus("status").notNull().default("active"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    suspendedReason: text("suspended_reason"),
    emailNotifications: boolean("email_notifications").notNull().default(true),
    /** Email a sign-in code after the password (always on for staff). */
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    /** Self-reported answer to "How did you hear about us?" (see lib/signup-sources). */
    signupSource: varchar("signup_source", { length: 32 }),
    signupSourceDetail: varchar("signup_source_detail", { length: 120 }),
    /** Campaign tags from the link that first brought this person to the site. */
    signupUtm: jsonb("signup_utm").$type<Record<string, string>>(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_lower_idx").on(sql`lower(${t.email})`),
    index("users_role_idx").on(t.role),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sessions_token_hash_idx").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: tokenPurpose("purpose").notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("auth_tokens_hash_idx").on(t.tokenHash), index("auth_tokens_user_idx").on(t.userId)],
);

export const authorProfiles = pgTable(
  "author_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 180 }).notNull(),
    penName: varchar("pen_name", { length: 160 }),
    displayName: varchar("display_name", { length: 160 }).notNull(),
    photoUrl: text("photo_url"),
    introduction: varchar("introduction", { length: 300 }),
    biography: text("biography"),
    country: varchar("country", { length: 2 }).notNull().default("ZM"),
    website: text("website"),
    socialLinks: jsonb("social_links").$type<Record<string, string>>().notNull().default({}),
    // Payout details are used by admins for manual withdrawal processing.
    payoutMethod: varchar("payout_method", { length: 32 }),
    payoutDetails: jsonb("payout_details").$type<Record<string, string>>(),
    isFeatured: boolean("is_featured").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("author_profiles_slug_idx").on(t.slug), index("author_profiles_featured_idx").on(t.isFeatured)],
);

export const readerProfiles = pgTable("reader_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  favouriteCategories: jsonb("favourite_categories").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const authorFollows = pgTable(
  "author_follows",
  {
    readerId: uuid("reader_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.readerId, t.authorId] }), index("author_follows_author_idx").on(t.authorId)],
);

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

export const bookCategories = pgTable(
  "book_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 140 }).notNull(),
    description: text("description"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("book_categories_slug_idx").on(t.slug)],
);

export const books = pgTable(
  "books",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id").references(() => bookCategories.id, { onDelete: "set null" }),
    slug: varchar("slug", { length: 200 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    subtitle: varchar("subtitle", { length: 250 }),
    description: text("description").notNull().default(""),
    authorName: varchar("author_name", { length: 160 }).notNull(),
    coverUrl: text("cover_url"),
    genre: varchar("genre", { length: 80 }),
    language: varchar("language", { length: 40 }).notNull().default("English"),
    isbn: varchar("isbn", { length: 20 }),
    publicationDate: date("publication_date"),
    edition: varchar("edition", { length: 40 }),
    // Imprint shown on the book page; null means published by lembavelle.
    publisherName: varchar("publisher_name", { length: 160 }),
    pageCount: integer("page_count"),
    keywords: jsonb("keywords").$type<string[]>().notNull().default([]),
    currency: varchar("currency", { length: 3 }).notNull().default("ZMW"),
    priceMinor: bigint("price_minor", { mode: "number" }).notNull().default(0),
    promoPriceMinor: bigint("promo_price_minor", { mode: "number" }),
    // Physical edition (future-ready inventory support).
    physicalAvailable: boolean("physical_available").notNull().default(false),
    physicalPriceMinor: bigint("physical_price_minor", { mode: "number" }),
    stockQuantity: integer("stock_quantity").notNull().default(0),
    allowDownload: boolean("allow_download").notNull().default(false),
    status: bookStatus("status").notNull().default("draft"),
    rejectionReason: text("rejection_reason"),
    /** Edits to a live book awaiting editorial review (applied on approval). */
    pendingChanges: jsonb("pending_changes").$type<Record<string, unknown> | null>(),
    pendingChangesAt: timestamp("pending_changes_at", { withTimezone: true }),
    adminNotes: text("admin_notes"),
    isFeatured: boolean("is_featured").notNull().default(false),
    isBestseller: boolean("is_bestseller").notNull().default(false),
    salesCount: integer("sales_count").notNull().default(0),
    ratingAverage: integer("rating_average_x100").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** When the launch posters were first emailed (claimed atomically to send once). */
    launchKitSentAt: timestamp("launch_kit_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("books_slug_idx").on(t.slug),
    index("books_author_idx").on(t.authorId),
    index("books_category_idx").on(t.categoryId),
    index("books_status_published_idx").on(t.status, t.publishedAt),
    index("books_sales_idx").on(t.salesCount),
    check("books_price_nonneg", sql`${t.priceMinor} >= 0`),
    check(
      "books_promo_valid",
      sql`${t.promoPriceMinor} IS NULL OR (${t.promoPriceMinor} >= 0 AND ${t.promoPriceMinor} < ${t.priceMinor})`,
    ),
    check("books_stock_nonneg", sql`${t.stockQuantity} >= 0`),
  ],
);

export const bookFiles = pgTable(
  "book_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    kind: bookFileKind("kind").notNull(),
    storageKey: text("storage_key").notNull(),
    originalName: varchar("original_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 120 }).notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    /** Replacement file for a live book, awaiting editorial approval. */
    pending: boolean("pending").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("book_files_book_kind_idx").on(t.bookId, t.kind, t.pending)],
);

/** Audiobook chapters, one audio file each. Included with the eBook for buyers. */
export const bookAudioTracks = pgTable(
  "book_audio_tracks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    storageKey: text("storage_key").notNull(),
    mimeType: varchar("mime_type", { length: 120 }).notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    /** Reported by the uploader's browser; for display only. */
    durationSeconds: integer("duration_seconds"),
    /** Anyone can listen to this chapter on the book's page. */
    isSample: boolean("is_sample").notNull().default(false),
    /** Readers only ever get chapters an administrator has approved. */
    approved: boolean("approved").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("book_audio_tracks_book_idx").on(t.bookId, t.position)],
);

export const bookReviews = pgTable(
  "book_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: smallint("rating").notNull(),
    title: varchar("title", { length: 160 }),
    body: text("body").notNull(),
    isVerifiedPurchase: boolean("is_verified_purchase").notNull().default(false),
    status: reviewStatus("status").notNull().default("visible"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("book_reviews_book_user_idx").on(t.bookId, t.userId),
    check("book_reviews_rating_range", sql`${t.rating} BETWEEN 1 AND 5`),
  ],
);

// ---------------------------------------------------------------------------
// Commerce
// ---------------------------------------------------------------------------

export const carts = pgTable(
  "carts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    guestTokenHash: varchar("guest_token_hash", { length: 64 }),
    currency: varchar("currency", { length: 3 }).notNull().default("ZMW"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("carts_user_idx").on(t.userId),
    uniqueIndex("carts_guest_idx").on(t.guestTokenHash),
  ],
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    format: itemFormat("format").notNull().default("digital"),
    quantity: integer("quantity").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("cart_items_unique_idx").on(t.cartId, t.bookId, t.format),
    check("cart_items_qty", sql`${t.quantity} BETWEEN 1 AND 99`),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: varchar("reference", { length: 40 }).notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    customerName: varchar("customer_name", { length: 160 }).notNull(),
    customerEmail: varchar("customer_email", { length: 320 }).notNull(),
    customerPhone: varchar("customer_phone", { length: 32 }).notNull(),
    customerCountry: varchar("customer_country", { length: 2 }).notNull(),
    shippingAddress: jsonb("shipping_address").$type<Record<string, string> | null>(),
    currency: varchar("currency", { length: 3 }).notNull().default("ZMW"),
    subtotalMinor: bigint("subtotal_minor", { mode: "number" }).notNull(),
    discountMinor: bigint("discount_minor", { mode: "number" }).notNull().default(0),
    totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
    status: orderStatus("status").notNull().default("pending"),
    // Opaque token letting a guest view their own order status page.
    accessTokenHash: varchar("access_token_hash", { length: 64 }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("orders_reference_idx").on(t.reference),
    index("orders_user_idx").on(t.userId),
    index("orders_email_idx").on(sql`lower(${t.customerEmail})`),
    index("orders_status_idx").on(t.status, t.createdAt),
    check("orders_total_nonneg", sql`${t.totalMinor} >= 0`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "restrict" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    titleSnapshot: varchar("title_snapshot", { length: 200 }).notNull(),
    format: itemFormat("format").notNull().default("digital"),
    unitPriceMinor: bigint("unit_price_minor", { mode: "number" }).notNull(),
    quantity: integer("quantity").notNull().default(1),
    lineTotalMinor: bigint("line_total_minor", { mode: "number" }).notNull(),
    fulfillmentStatus: fulfillmentStatus("fulfillment_status").notNull().default("not_required"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), index("order_items_author_idx").on(t.authorId)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    provider: varchar("provider", { length: 32 }).notNull().default("lipila"),
    environment: varchar("environment", { length: 16 }).notNull(),
    method: paymentMethod("method").notNull(),
    // referenceId we send to Lipila. Unique per attempt.
    providerReference: varchar("provider_reference", { length: 64 }).notNull(),
    providerTransactionId: varchar("provider_transaction_id", { length: 128 }),
    accountNumber: varchar("account_number", { length: 32 }),
    operator: varchar("operator", { length: 32 }),
    currency: varchar("currency", { length: 3 }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    status: paymentStatus("status").notNull().default("initiated"),
    providerStatus: varchar("provider_status", { length: 40 }),
    providerMessage: text("provider_message"),
    redirectUrl: text("redirect_url"),
    rawInitResponse: jsonb("raw_init_response"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payments_provider_ref_idx").on(t.provider, t.providerReference),
    index("payments_order_idx").on(t.orderId),
    index("payments_status_idx").on(t.status, t.createdAt),
  ],
);

/** Every inbound webhook and outbound provider call is logged here. */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    source: varchar("source", { length: 32 }).notNull(), // webhook | status_check | initiation
    externalEventId: varchar("external_event_id", { length: 128 }),
    signatureValid: boolean("signature_valid"),
    status: varchar("status", { length: 40 }),
    payload: jsonb("payload"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payment_events_external_idx")
      .on(t.source, t.externalEventId)
      .where(sql`${t.externalEventId} IS NOT NULL`),
    index("payment_events_payment_idx").on(t.paymentId),
  ],
);

export const readerLibraries = pgTable(
  "reader_libraries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    // Guest purchases are linked by email until the guest registers.
    email: varchar("email", { length: 320 }).notNull(),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "restrict" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    downloadCount: integer("download_count").notNull().default(0),
    lastDownloadAt: timestamp("last_download_at", { withTimezone: true }),
    // Downloads made through the emailed link (no sign-in), capped separately.
    linkDownloadCount: integer("link_download_count").notNull().default(0),
    linkSentAt: timestamp("link_sent_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("reader_libraries_email_book_idx").on(sql`lower(${t.email})`, t.bookId),
    index("reader_libraries_user_idx").on(t.userId),
  ],
);

export const readingProgress = pgTable(
  "reading_progress",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    // EPUB CFI string or PDF page number (as string).
    location: text("location").notNull(),
    percent: smallint("percent").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.bookId] })],
);

export const bookmarks = pgTable(
  "bookmarks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    location: text("location").notNull(),
    label: varchar("label", { length: 200 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bookmarks_user_book_idx").on(t.userId, t.bookId)],
);

// ---------------------------------------------------------------------------
// Finance ledger
// ---------------------------------------------------------------------------

export const authorEarnings = pgTable(
  "author_earnings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    orderItemId: uuid("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "restrict" }),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "restrict" }),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "restrict" }),
    orderReference: varchar("order_reference", { length: 40 }).notNull(),
    paymentReference: varchar("payment_reference", { length: 128 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    grossMinor: bigint("gross_minor", { mode: "number" }).notNull(),
    commissionBps: integer("commission_bps").notNull(),
    platformCommissionMinor: bigint("platform_commission_minor", { mode: "number" }).notNull(),
    authorEarningMinor: bigint("author_earning_minor", { mode: "number" }).notNull(),
    paymentStatus: varchar("payment_status", { length: 20 }).notNull().default("confirmed"),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("author_earnings_item_idx").on(t.orderItemId),
    index("author_earnings_author_idx").on(t.authorId, t.createdAt),
    check(
      "author_earnings_split",
      sql`${t.platformCommissionMinor} + ${t.authorEarningMinor} = ${t.grossMinor}`,
    ),
  ],
);

export const platformCommissions = pgTable(
  "platform_commissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    orderItemId: uuid("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "restrict" }),
    earningId: uuid("earning_id")
      .notNull()
      .references(() => authorEarnings.id, { onDelete: "restrict" }),
    currency: varchar("currency", { length: 3 }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    commissionBps: integer("commission_bps").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("platform_commissions_item_idx").on(t.orderItemId)],
);

export const withdrawalRequests = pgTable(
  "withdrawal_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    currency: varchar("currency", { length: 3 }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    payoutMethod: varchar("payout_method", { length: 32 }).notNull(),
    payoutDetails: jsonb("payout_details").$type<Record<string, string>>().notNull(),
    status: withdrawalStatus("status").notNull().default("requested"),
    adminNote: text("admin_note"),
    payoutReference: varchar("payout_reference", { length: 128 }),
    processedBy: uuid("processed_by").references(() => users.id, { onDelete: "set null" }),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("withdrawal_requests_author_idx").on(t.authorId, t.createdAt),
    index("withdrawal_requests_status_idx").on(t.status),
    check("withdrawal_positive", sql`${t.amountMinor} > 0`),
  ],
);

// ---------------------------------------------------------------------------
// Content & engagement
// ---------------------------------------------------------------------------

export const blogArticles = pgTable(
  "blog_articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: varchar("slug", { length: 200 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    excerpt: varchar("excerpt", { length: 400 }),
    body: text("body").notNull().default(""),
    featuredImageUrl: text("featured_image_url"),
    category: varchar("category", { length: 60 }).notNull(),
    authorUserId: uuid("author_user_id").references(() => users.id, { onDelete: "set null" }),
    bylineName: varchar("byline_name", { length: 160 }),
    status: articleStatus("status").notNull().default("draft"),
    seoTitle: varchar("seo_title", { length: 70 }),
    seoDescription: varchar("seo_description", { length: 170 }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("blog_articles_slug_idx").on(t.slug), index("blog_articles_status_idx").on(t.status, t.publishedAt)],
);

export const sitePages = pgTable(
  "site_pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: varchar("slug", { length: 100 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body").notNull().default(""),
    seoDescription: varchar("seo_description", { length: 170 }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("site_pages_slug_idx").on(t.slug)],
);

export const homepageBanners = pgTable("homepage_banners", {
  id: uuid("id").primaryKey().defaultRandom(),
  eyebrow: varchar("eyebrow", { length: 80 }),
  title: varchar("title", { length: 160 }).notNull(),
  body: varchar("body", { length: 400 }),
  ctaLabel: varchar("cta_label", { length: 60 }),
  ctaHref: varchar("cta_href", { length: 300 }),
  imageUrl: text("image_url"),
  placement: varchar("placement", { length: 30 }).notNull().default("promo"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const newsletterSubscribers = pgTable(
  "newsletter_subscribers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 320 }).notNull(),
    name: varchar("name", { length: 160 }),
    interests: jsonb("interests").$type<string[]>().notNull().default([]),
    status: varchar("status", { length: 20 }).notNull().default("subscribed"),
    providerSyncedAt: timestamp("provider_synced_at", { withTimezone: true }),
    unsubscribeTokenHash: varchar("unsubscribe_token_hash", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("newsletter_email_idx").on(sql`lower(${t.email})`)],
);

export const contactMessages = pgTable("contact_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  topic: varchar("topic", { length: 60 }).notNull().default("general"),
  message: text("message").notNull(),
  isResolved: boolean("is_resolved").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 60 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body"),
    href: varchar("href", { length: 300 }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Platform
// ---------------------------------------------------------------------------

export const platformSettings = pgTable("platform_settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 40 }).notNull(),
    entityId: varchar("entity_id", { length: 80 }),
    details: jsonb("details"),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_created_idx").on(t.createdAt), index("audit_logs_entity_idx").on(t.entityType, t.entityId)],
);

export const rateLimits = pgTable("rate_limits", {
  key: varchar("key", { length: 200 }).primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Book = typeof books.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Role = (typeof userRole.enumValues)[number];
export type BookStatus = (typeof bookStatus.enumValues)[number];
