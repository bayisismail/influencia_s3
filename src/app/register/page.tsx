import type { Metadata } from "next";
import { PageShell } from "@/components/public/PageShell";
import { RegistrationForm } from "@/components/public/registration/RegistrationForm";
import { edition } from "@/modules/events/site-content";
import { getRegistrationFormConfig } from "@/modules/content/queries";

export const metadata: Metadata = { title: "Register · Influencia", description: `Reserve your seat for ${edition.title} ${edition.editionLabel}, ${edition.dateLabel}.` };

export default async function Page() {
  const config = await getRegistrationFormConfig();
  return (
    <PageShell title={config.title} eyebrow={`${edition.editionLabel} · ${edition.dateLabel}`}>
      <p className="mb-10 text-charcoal/80">{config.description}</p>
      <RegistrationForm config={config} />
    </PageShell>
  );
}
