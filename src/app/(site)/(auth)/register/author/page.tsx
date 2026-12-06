import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { registerAuthorAction, signOutAction } from "@/actions/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { Button } from "@/components/ui/button";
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
  const user = await getCurrentUser();
  if (user?.role === "author") redirect("/dashboard");
  if (user) {
    return (
      <div className="container-page max-w-xl py-16 md:py-24">
        <p className="eyebrow mb-3">Become an author</p>
        <h1 className="mb-4 text-4xl text-forest">You&apos;re signed in as {user.email}.</h1>
        <p className="mb-8 text-ink-soft">
          Author accounts are separate from reader and staff accounts. Sign out, then create your author account with a
          different email address.
        </p>
        <form action={signOutAction}>
          <input type="hidden" name="next" value="/register/author" />
          <Button type="submit">Sign out and create an author account</Button>
        </form>
      </div>
    );
  }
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
