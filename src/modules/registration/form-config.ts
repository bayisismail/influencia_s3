export const REGISTRATION_FORM_FIELDS = [
  { id: "full_name", label: "Full name", hint: "", required: true, visible: true, locked: true },
  { id: "email", label: "Email", hint: "", required: true, visible: true, locked: true },
  { id: "mobile", label: "Mobile number", hint: "10-digit Indian number or with country code", required: true, visible: true, locked: true },
  { id: "whatsapp", label: "WhatsApp number", hint: "Leave blank if same as mobile", required: false, visible: true, locked: false },
  { id: "organization", label: "Organization / institution", hint: "", required: true, visible: true, locked: false },
  { id: "designation", label: "Designation", hint: "", required: true, visible: true, locked: false },
  { id: "department", label: "Department / industry", hint: "", required: true, visible: true, locked: false },
  { id: "city", label: "City", hint: "", required: true, visible: true, locked: false },
  { id: "category", label: "Participant category", hint: "", required: true, visible: true, locked: true },
  { id: "previous_participation", label: "Attended a previous Influencia?", hint: "", required: false, visible: true, locked: false },
] as const;

export type RegistrationFormFieldId = (typeof REGISTRATION_FORM_FIELDS)[number]["id"];
export type RegistrationFormField = {
  id: RegistrationFormFieldId;
  label: string;
  hint: string;
  required: boolean;
  visible: boolean;
  order: number;
};

export type RegistrationFormConfig = {
  title: string;
  description: string;
  submitLabel: string;
  fields: RegistrationFormField[];
};

export const DEFAULT_REGISTRATION_FORM_CONFIG: RegistrationFormConfig = {
  title: "Reserve Your Seat",
  description: "Open to entrepreneurs, corporate professionals, college faculty, students, business owners, managers and leaders, and the general public. Registration is paid; seats are confirmed after payment verification and organizer approval.",
  submitLabel: "Submit registration",
  fields: REGISTRATION_FORM_FIELDS.map((field, order) => ({
    id: field.id,
    label: field.label,
    hint: field.hint,
    required: field.required,
    visible: field.visible,
    order: order + 1,
  })),
};

const REQUIRED_FIELD_IDS = new Set<RegistrationFormFieldId>(["full_name", "email", "mobile", "category"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeRegistrationFormConfig(value: unknown): RegistrationFormConfig {
  if (!isRecord(value) || !Array.isArray(value.fields)) return DEFAULT_REGISTRATION_FORM_CONFIG;

  const savedFields = new Map(
    value.fields.filter(isRecord).map((field) => [field.id, field]),
  );
  const fields = REGISTRATION_FORM_FIELDS.map((definition, index) => {
    const saved = savedFields.get(definition.id);
    if (!saved) return DEFAULT_REGISTRATION_FORM_CONFIG.fields[index];
    const visible = definition.locked ? true : typeof saved.visible === "boolean" ? saved.visible : definition.visible;
    return {
      id: definition.id,
      label: typeof saved.label === "string" && saved.label.trim() ? saved.label.trim() : definition.label,
      hint: typeof saved.hint === "string" ? saved.hint.trim() : definition.hint,
      visible,
      required: definition.locked || REQUIRED_FIELD_IDS.has(definition.id)
        ? true
        : visible && typeof saved.required === "boolean" ? saved.required : definition.required,
      order: typeof saved.order === "number" && Number.isInteger(saved.order) ? saved.order : index + 1,
    };
  }).sort((a, b) => a.order - b.order);

  return {
    title: typeof value.title === "string" && value.title.trim()
      ? value.title.trim()
      : DEFAULT_REGISTRATION_FORM_CONFIG.title,
    description: typeof value.description === "string"
      ? value.description.trim()
      : DEFAULT_REGISTRATION_FORM_CONFIG.description,
    submitLabel: typeof value.submitLabel === "string" && value.submitLabel.trim()
      ? value.submitLabel.trim()
      : DEFAULT_REGISTRATION_FORM_CONFIG.submitLabel,
    fields,
  };
}
