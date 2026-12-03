import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { registerAuthorAction } from "@/actions/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { getCurrentUser } from "@/server/auth";

export const metadata: Metadata = {
  title: "Become an author",
  description: "Create a free author account on lembavelle. and publish your book to readers in Zambia, Africa and beyond.",
};

const STEPS = [
  ["Create your profile", "Tell readers who you are and what you write."],
  ["Upload your book", "EPUB or PDF, a cover, a description and your price."],
  ["Editorial review", "Our team reviews every title before it goes live."],
  ["Earn from every sale", "Track sales and withdraw to mobile money or bank."],
];

export default async function AuthorRegisterPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <AuthShell
      eyebrow="Publish with lembavelle."
      title="Every story deserves to be read."
      intro={<p>Join a community of independent African authors. Publishing is free — you earn the majority of every confirmed sale.</p>}
      aside={
        <ol className="space-y-6">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="font-display text-3xl text-sage">0{i + 1}</span>
              <div>
                <p className="font-medium text-forest">{t}</p>
                <p className="text-sm text-ink-soft">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      }
    >
      <RegisterForm action={registerAuthorAction} author />
    </AuthShell>
  );
}
