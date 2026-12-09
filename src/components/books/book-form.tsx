"use client";

import { saveBookAction } from "@/actions/author";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { ImageUpload } from "@/components/forms/uploads";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { minorToDecimalString } from "@/lib/money";

export type BookFormValues = {
  id?: string;
  title: string;
  subtitle: string | null;
  description: string;
  authorName: string;
  coverUrl: string | null;
  categoryId: string | null;
  genre: string | null;
  language: string;
  isbn: string | null;
  publicationDate: string | null;
  edition: string | null;
  publisherName: string | null;
  pageCount: number | null;
  keywords: string[];
  priceMinor: number;
  promoPriceMinor: number | null;
  physicalAvailable: boolean;
  physicalPriceMinor: number | null;
  stockQuantity: number;
  allowDownload: boolean;
};

const LANGUAGES = ["English", "Bemba", "Nyanja", "Tonga", "Lozi", "Kaonde", "Lunda", "Luvale", "Swahili", "French", "Portuguese", "Other"];

export function BookForm({
  book,
  categories,
  locked,
  live,
}: {
  book: BookFormValues;
  categories: { id: string; name: string }[];
  locked?: boolean;
  live?: boolean;
}) {
  const money = (m: number | null) => (m === null || m === undefined ? "" : minorToDecimalString(m));
  return (
    <ActionForm action={saveBookAction} className="space-y-10">
      {(s) => {
        const v = (k: string, fallback: string | number | null | undefined) => s.values?.[k] ?? (fallback ?? "").toString();
        const err = (k: string) => s.fieldErrors?.[k];
        return (
          <fieldset disabled={locked} className="space-y-10 disabled:opacity-70">
            <input type="hidden" name="bookId" value={book.id ?? ""} />

            <section className="space-y-5">
              <h2 className="text-2xl text-forest">The book</h2>
              {live && (
                <p className="text-sm text-ink-soft">
                  This book is live. Changes to the content below are reviewed by our editors before they appear; price changes apply immediately.
                </p>
              )}
              <Field label="Title" htmlFor="title" required error={err("title")}>
                <Input id="title" name="title" required maxLength={200} defaultValue={v("title", book.title)} />
              </Field>
              <Field label="Subtitle" htmlFor="subtitle" error={err("subtitle")}>
                <Input id="subtitle" name="subtitle" maxLength={250} defaultValue={v("subtitle", book.subtitle)} />
              </Field>
              <Field label="Author name (as shown on the book)" htmlFor="authorName" required error={err("authorName")}>
                <Input id="authorName" name="authorName" required defaultValue={v("authorName", book.authorName)} />
              </Field>
              <Field
                label="Description"
                htmlFor="description"
                required
                error={err("description")}
                hint="At least 80 characters. You can use **bold**, *italic*, ## headings and - lists."
              >
                <Textarea id="description" name="description" rows={10} defaultValue={v("description", book.description)} />
              </Field>
              <Field label="Cover image" required hint="Required before submitting for review.">
                <ImageUpload name="coverUrl" purpose="cover" defaultValue={s.values?.coverUrl ?? book.coverUrl} label="Upload cover" />
              </Field>
            </section>

            <section className="space-y-5 border-t hairline pt-8">
              <h2 className="text-2xl text-forest">Classification</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Category" htmlFor="categoryId" required error={err("categoryId")}>
                  <Select id="categoryId" name="categoryId" defaultValue={v("categoryId", book.categoryId)}>
                    <option value="">Choose a category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Genre" htmlFor="genre" hint="e.g. Literary fiction, Memoir" error={err("genre")}>
                  <Input id="genre" name="genre" maxLength={80} defaultValue={v("genre", book.genre)} />
                </Field>
                <Field label="Language" htmlFor="language" required>
                  <Select id="language" name="language" defaultValue={v("language", book.language)}>
                    {LANGUAGES.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Keywords" htmlFor="keywords" hint="Comma separated, up to 15." error={err("keywords")}>
                  <Input id="keywords" name="keywords" defaultValue={v("keywords", book.keywords.join(", "))} />
                </Field>
              </div>
            </section>

            <section className="space-y-5 border-t hairline pt-8">
              <h2 className="text-2xl text-forest">Publication information</h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="ISBN (optional)" htmlFor="isbn" error={err("isbn")}>
                  <Input id="isbn" name="isbn" defaultValue={v("isbn", book.isbn)} />
                </Field>
                <Field label="Publication date" htmlFor="publicationDate" error={err("publicationDate")}>
                  <Input id="publicationDate" name="publicationDate" type="date" defaultValue={v("publicationDate", book.publicationDate)} />
                </Field>
                <Field label="Edition" htmlFor="edition" error={err("edition")}>
                  <Input id="edition" name="edition" placeholder="First edition" defaultValue={v("edition", book.edition)} />
                </Field>
                <Field label="Number of pages" htmlFor="pageCount" error={err("pageCount")}>
                  <Input id="pageCount" name="pageCount" type="number" min={1} defaultValue={v("pageCount", book.pageCount)} />
                </Field>
              </div>
              <Field
                label="Publisher (optional)"
                htmlFor="publisherName"
                hint="The imprint that first published the book, if any. Leave blank if you are publishing with lembavelle."
                error={err("publisherName")}
              >
                <Input id="publisherName" name="publisherName" maxLength={160} defaultValue={v("publisherName", book.publisherName)} />
              </Field>
            </section>

            <section className="space-y-5 border-t hairline pt-8">
              <h2 className="text-2xl text-forest">Pricing & format</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="eBook price (ZMW)" htmlFor="price" required error={err("price")} hint="e.g. 150 or 149.99">
                  <Input id="price" name="price" inputMode="decimal" required defaultValue={v("price", book.id ? money(book.priceMinor) : "")} />
                </Field>
                <Field label="Promotional price (optional)" htmlFor="promoPrice" error={err("promoPrice")} hint="Must be lower than the regular price.">
                  <Input id="promoPrice" name="promoPrice" inputMode="decimal" defaultValue={v("promoPrice", money(book.promoPriceMinor))} />
                </Field>
              </div>
              <fieldset className="border hairline p-5">
                <legend className="px-1 text-sm font-medium text-charcoal">How can buyers access your book?</legend>
                {(() => {
                  const downloads = s.values ? s.values.allowDownload === "on" : book.allowDownload;
                  return (
                    <div className="mt-2 space-y-4">
                      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-soft">
                        <input type="radio" name="allowDownload" value="off" defaultChecked={!downloads} className="mt-0.5 size-4 accent-forest" />
                        <span>
                          <strong className="text-charcoal">Read online only (recommended)</strong>
                          <br />
                          Buyers read in the Lembavelle reader on any device. No file is handed over, which makes your book much
                          harder to share or pirate.
                        </span>
                      </label>
                      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-soft">
                        <input type="radio" name="allowDownload" value="on" defaultChecked={downloads} className="mt-0.5 size-4 accent-forest" />
                        <span>
                          <strong className="text-charcoal">Read online and download</strong>
                          <br />
                          Buyers can also download the PDF/EPUB a limited number of times. Convenient for offline reading, but
                          once a file is downloaded it can be copied and shared.
                        </span>
                      </label>
                    </div>
                  );
                })()}
              </fieldset>
              <div className="border hairline bg-cream/40 p-5">
                <Checkbox
                  name="physicalAvailable"
                  defaultChecked={s.values ? s.values.physicalAvailable === "on" : book.physicalAvailable}
                  label={<strong className="text-charcoal">I also sell a print edition</strong>}
                />
                <div className="mt-4 grid gap-5 sm:grid-cols-2">
                  <Field label="Print price (ZMW)" htmlFor="physicalPrice" error={err("physicalPrice")}>
                    <Input id="physicalPrice" name="physicalPrice" inputMode="decimal" defaultValue={v("physicalPrice", money(book.physicalPriceMinor))} />
                  </Field>
                  <Field label="Copies in stock" htmlFor="stockQuantity">
                    <Input id="stockQuantity" name="stockQuantity" type="number" min={0} defaultValue={v("stockQuantity", book.stockQuantity)} />
                  </Field>
                </div>
              </div>
            </section>

            <div className="sticky bottom-0 -mx-1 flex items-center gap-3 border-t hairline bg-ivory/95 px-1 py-4 backdrop-blur">
              <SubmitButton pendingLabel="Saving…">{book.id ? "Save changes" : "Save draft"}</SubmitButton>
              <span className="text-xs text-ink-soft">Drafts are private until you submit them for review.</span>
            </div>
          </fieldset>
        );
      }}
    </ActionForm>
  );
}
