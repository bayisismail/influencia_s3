import { z } from "zod";

import { CATEGORIES } from "./categories";
import {
  DEFAULT_REGISTRATION_FORM_CONFIG,
  type CustomRegistrationField,
  type RegistrationFormConfig,
  type RegistrationFormFieldId,
} from "./form-config";
export { CATEGORIES };

const AUTOMATIC_REGISTRATION_CATEGORY = "general_public";

/** Strip control characters and collapse whitespace. */
export function clean(s: string): string {
  return s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

/** Normalise to +<digits>. 10-digit Indian mobiles (6–9…) get +91. Returns null if invalid. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  if (/^\+?91[6-9]\d{9}$/.test(digits)) return `+91${digits.replace(/^\+?91/, "")}`;
  if (/^\+[1-9]\d{9,14}$/.test(digits)) return digits;
  return null;
}

const text = (label: string, max: number, min = 1) =>
  z.string().transform(clean).pipe(z.string().min(min, `${label} is required`).max(max, `${label} is too long`));
const optionalText = (max: number) =>
  z.string().optional().transform((v) => clean(v ?? "")).pipe(z.string().max(max, "Too long"));
const phone = (label: string) =>
  z.string().transform((v) => normalizePhone(v)).refine((v): v is string => v !== null, `Enter a valid ${label}`);

const configuredText = (label: string, max: number, required: boolean) => {
  const parsed = z.string().optional().transform((v) => clean(v ?? ""));
  return parsed.pipe(required
    ? z.string().min(1, `${label} is required`).max(max, `${label} is too long`)
    : z.string().max(max, "Too long"));
};

const configuredPhone = (required: boolean) =>
  z.string().optional()
    .transform((v) => (v && v.trim() ? normalizePhone(v) : ""))
    .refine((v) => v !== null, "Enter a valid WhatsApp number")
    .refine((v) => !required || v !== "", "WhatsApp number is required");

function customFieldSchema(field: CustomRegistrationField) {
  const emptyToUndefined = (value: unknown) =>
    typeof value === "string" && value.trim() === "" ? undefined : value;

  switch (field.type) {
    case "short_answer":
    case "paragraph": {
      const normalize = (value: string) => field.type === "paragraph"
        ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim()
        : clean(value);
      const answer = z.string().transform(normalize).pipe(field.required
        ? z.string().min(1, "This question is required").max(5000, "Answer is too long")
        : z.string().max(5000, "Answer is too long"));
      return z.preprocess(emptyToUndefined, field.required ? answer : answer.optional());
    }
    case "number": {
      const answer = z.coerce.number().finite("Enter a valid number");
      return z.preprocess(emptyToUndefined, field.required ? answer : answer.optional());
    }
    case "date": {
      const answer = z.string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date")
        .refine((value) => {
          const date = new Date(`${value}T00:00:00.000Z`);
          return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
        }, "Enter a valid date");
      return z.preprocess(emptyToUndefined, field.required ? answer : answer.optional());
    }
    case "dropdown":
    case "multiple_choice":
    case "yes_no": {
      const answer = z.string().refine((value) => field.options.includes(value), "Select one of the available options");
      return z.preprocess(emptyToUndefined, field.required
        ? answer
        : answer.optional());
    }
    case "checkboxes": {
      const answer = z.array(z.string())
        .max(field.options.length)
        .refine((values) => new Set(values).size === values.length && values.every((value) => field.options.includes(value)),
          "Select only the available options");
      return field.required ? answer.min(1, "Select at least one option") : answer;
    }
  }
}

export function createRegistrationSchema(config: RegistrationFormConfig) {
  const required = (id: RegistrationFormFieldId) => {
    const field = config.fields.find((item) => item.id === id);
    return !!field?.visible && field.required;
  };
  const customFields: Record<string, z.ZodType> = {};
  for (const field of config.customFields) customFields[`custom_${field.id}`] = customFieldSchema(field);
  return z.object({
    full_name: text("Full name", 120, 2),
    mobile: phone("mobile number"),
    whatsapp: configuredPhone(required("whatsapp")),
    email: z.string().transform((v) => v.trim().toLowerCase()).pipe(z.email("Enter a valid email address").max(200)),
    organization: configuredText("Organization / institution", 160, required("organization")),
    designation: configuredText("Designation", 120, required("designation")),
    department: configuredText("Department / industry", 120, required("department")),
    city: configuredText("City", 80, required("city")),
    category: z.preprocess(
      () => AUTOMATIC_REGISTRATION_CATEGORY,
      z.literal(AUTOMATIC_REGISTRATION_CATEGORY),
    ),
    previous_participation: z.preprocess((v) => v === "yes" || v === "true" || v === true, z.boolean()),
    consent: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean().refine((v) => v, "You must accept the privacy policy to register")),
    whatsapp_updates: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
    website: optionalText(0).optional(), // honeypot: must stay empty
    ...customFields,
  });
}

export const registrationSchema = createRegistrationSchema(DEFAULT_REGISTRATION_FORM_CONFIG);

export type RegistrationInput = z.output<typeof registrationSchema>;

export const statusLookupSchema = z.object({
  reference: z.string().transform((v) => clean(v).toUpperCase()).pipe(z.string().regex(/^[A-Z0-9]{2,8}-[A-Z0-9]{6}$/)),
  contact: z.string().transform(clean).pipe(z.string().min(5).max(200)),
});
