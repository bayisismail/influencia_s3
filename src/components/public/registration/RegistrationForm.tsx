"use client";
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { submitRegistration, type RegisterState } from "@/modules/registration/actions";
import { CATEGORIES } from "@/modules/registration/categories";
import type { RegistrationFormConfig, RegistrationFormField } from "@/modules/registration/form-config";
import { contacts, edition, waLink } from "@/modules/events/site-content";
import { Field, inputCls } from "./Field";
import { PaymentPanel } from "./PaymentPanel";

const MESSAGES: Record<string, string> = {
  registration_closed: "Registration is currently closed.",
  deadline_passed: "The registration deadline has passed.",
  duplicate_registration: "This email is already registered for this edition. Use Registration Status to check it.",
  capacity_full: "All seats are currently taken. Please contact the team about the waiting list.",
  edition_not_found: "This edition could not be found.",
  unavailable: "We couldn’t complete your registration right now. Please try again in a few minutes or contact the team.",
  validation: "Please correct the highlighted fields.",
};

export function RegistrationForm({ config }: { config: RegistrationFormConfig }) {
  const [state, action, pending] = useActionState<RegisterState, FormData>(submitRegistration, null);
  const [email, setEmail] = useState("");

  if (state?.ok) {
    const office = contacts[0];
    return (
      <div role="status" className="rounded-2xl border border-crimson/20 bg-white p-8">
        <p className="text-xs uppercase tracking-[0.3em] text-crimson">Registration received</p>
        <h2 className="mt-2 font-serif text-3xl">Your reference</h2>
        <p className="mt-3 select-all font-display text-5xl tracking-wider text-crimson">{state.reference}</p>
        <p className="mt-4 text-charcoal/80">Keep this reference. Your seat is confirmed only after payment is verified and the organizers approve your registration.</p>
        <div className="mt-6 flex flex-wrap gap-4 text-sm font-semibold">
          <Link href="/registration-status" className="text-crimson underline underline-offset-4">Check status</Link>
          <a href={waLink(office.wa, `Hello, I registered for ${edition.title} ${edition.editionLabel}. My reference is ${state.reference}.`)} target="_blank" rel="noopener noreferrer" className="text-crimson underline underline-offset-4">Message the office on WhatsApp</a>
        </div>
        <PaymentPanel reference={state.reference} contact={email} />
      </div>
    );
  }

  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};
  const e = (k: string) => fe[k];
  const sel = (k: string) => ({ id: k, name: k, className: inputCls, "aria-invalid": e(k) ? true : undefined, "aria-describedby": e(k) ? `${k}-err` : undefined });
  const renderField = (field: RegistrationFormField) => {
    if (!field.visible) return null;
    const required = field.required;
    const props = { ...sel(field.id), required };
    switch (field.id) {
      case "full_name":
        return <Field label={field.label} name={field.id} hint={field.hint} errors={e(field.id)}><input {...props} autoComplete="name" /></Field>;
      case "email":
        return <Field label={field.label} name={field.id} hint={field.hint} errors={e(field.id)}><input {...props} type="email" autoComplete="email" /></Field>;
      case "mobile":
        return <Field label={field.label} name={field.id} hint={field.hint} errors={e(field.id)}><input {...props} type="tel" inputMode="tel" autoComplete="tel" /></Field>;
      case "whatsapp":
        return <Field label={field.label} name={field.id} hint={field.hint} errors={e(field.id)}><input {...props} type="tel" inputMode="tel" /></Field>;
      case "organization":
        return <Field label={field.label} name={field.id} hint={field.hint} errors={e(field.id)}><input {...props} autoComplete="organization" /></Field>;
      case "designation":
        return <Field label={field.label} name={field.id} hint={field.hint} errors={e(field.id)}><input {...props} autoComplete="organization-title" /></Field>;
      case "department":
      case "city":
        return <Field label={field.label} name={field.id} hint={field.hint} errors={e(field.id)}><input {...props} autoComplete={field.id === "city" ? "address-level2" : undefined} /></Field>;
      case "category":
        return (
          <Field label={field.label} name={field.id} hint={field.hint} errors={e(field.id)}>
            <select {...props} defaultValue="">
              <option value="" disabled>Select…</option>
              {CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
            </select>
          </Field>
        );
      case "previous_participation":
        return (
          <Field label={field.label} name={field.id} hint={field.hint} errors={e(field.id)}>
            <select {...props} defaultValue="no"><option value="no">No</option><option value="yes">Yes</option></select>
          </Field>
        );
    }
  };

  return (
    <form noValidate onSubmit={(ev) => {
      // Dispatch manually: a form `action` prop makes React reset every field after submit, wiping the user's input on validation errors.
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget);
      setEmail(String(fd.get("email") ?? "").trim().toLowerCase());
      startTransition(() => action(fd));
    }} className="space-y-6" aria-busy={pending}>
      {state && !state.ok && <p role="alert" className="rounded-xl bg-crimson/10 p-4 text-crimson">{MESSAGES[state.code]}</p>}
      <div className="grid gap-6 sm:grid-cols-2">
        {config.fields.map((field) => <div key={field.id}>{renderField(field)}</div>)}
      </div>

      {/* Honeypot: hidden from people and assistive tech */}
      <div aria-hidden className="absolute -left-[9999px]"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>

      <div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" className="mt-1 h-5 w-5 accent-crimson" required aria-describedby={e("consent") ? "consent-err" : undefined} />
          <span>I agree to the <Link href="/privacy" className="underline">Privacy Policy</Link> and <Link href="/terms" className="underline">Terms</Link>, and consent to being contacted about this event.</span>
        </label>
        {e("consent") && <p id="consent-err" role="alert" className="mt-1 text-sm text-crimson">{e("consent")![0]}</p>}
      </div>

      <button type="submit" disabled={pending} className="rounded-full bg-crimson px-8 py-4 text-sm font-semibold uppercase tracking-[0.15em] text-white transition hover:bg-maroon disabled:opacity-60">
        {pending ? "Submitting…" : config.submitLabel}
      </button>
    </form>
  );
}
