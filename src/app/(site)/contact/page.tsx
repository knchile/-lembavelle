import type { Metadata } from "next";
import { getSetting } from "@/server/settings";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the lembavelle. team — reader support, author support and publisher partnerships.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const [{ topic }, email] = await Promise.all([searchParams, getSetting("contact_email")]);
  return (
    <div className="container-page grid gap-14 py-14 md:py-20 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <p className="eyebrow mb-3">Contact</p>
        <h1 className="text-5xl text-forest md:text-6xl">We&apos;d love to hear from you.</h1>
        <p className="mt-5 text-ink-soft">Questions about an order, your author account or a partnership? Send us a message and our team will reply within two working days.</p>
        <p className="mt-8 text-sm">
          <span className="eyebrow block">Email</span>
          <a href={`mailto:${email}`} className="mt-1 inline-block font-display text-2xl text-forest">
            {email}
          </a>
        </p>
        <p className="mt-6 text-sm text-ink-soft">Lusaka, Zambia</p>
      </div>
      <div className="border hairline bg-white p-6 sm:p-10 lg:col-span-6 lg:col-start-7">
        <ContactForm topic={topic} />
      </div>
    </div>
  );
}
