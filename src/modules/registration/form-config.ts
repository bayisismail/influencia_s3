export const REGISTRATION_FORM_FIELDS = [
  { id: "full_name", label: "Full name", hint: "", required: true, visible: true, locked: true },
  { id: "email", label: "Email", hint: "", required: true, visible: true, locked: true },
  { id: "mobile", label: "Mobile number", hint: "10-digit Indian number or with country code", required: true, visible: true, locked: true },
  { id: "whatsapp", label: "WhatsApp number", hint: "Leave blank if same as mobile", required: false, visible: true, locked: false },
  { id: "organization", label: "Organization / institution", hint: "", required: true, visible: true, locked: false },
  { id: "designation", label: "Designation", hint: "", required: true, visible: true, locked: false },
  { id: "department", label: "Department / industry", hint: "", required: true, visible: true, locked: false },
  { id: "city", label: "City", hint: "", required: true, visible: true, locked: false },
  { id: "previous_participation", label: "Attended a previous Influencia?", hint: "", required: false, visible: true, locked: false },
  { id: "category", label: "Participant category", hint: "Choose the category that best describes you", required: true, visible: true, locked: true },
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

export const CUSTOM_REGISTRATION_FIELD_TYPES = [
  "short_answer",
  "paragraph",
  "dropdown",
  "multiple_choice",
  "checkboxes",
  "yes_no",
  "number",
  "date",
] as const;

export type CustomRegistrationFieldType = (typeof CUSTOM_REGISTRATION_FIELD_TYPES)[number];

export type CustomRegistrationField = {
  id: string;
  type: CustomRegistrationFieldType;
  label: string;
  hint: string;
  required: boolean;
  options: string[];
  order: number;
};

export type RegistrationFormConfig = {
  title: string;
  description: string;
  submitLabel: string;
  fields: RegistrationFormField[];
  customFields: CustomRegistrationField[];
};

export const DEFAULT_REGISTRATION_FORM_CONFIG: RegistrationFormConfig = {
  title: "Reserve Your Seat",
  description: "Open to entrepreneurs, corporate professionals, college faculty, business owners, and managers and leaders. Registration is paid; seats are confirmed after payment verification and organizer approval.",
  submitLabel: "Submit registration",
  fields: REGISTRATION_FORM_FIELDS.map((field, order) => ({
    id: field.id,
    label: field.label,
    hint: field.hint,
    required: field.required,
    visible: field.visible,
    order: order + 1,
  })),
  customFields: [],
};

const REQUIRED_FIELD_IDS = new Set<RegistrationFormFieldId>(["full_name", "email", "mobile", "category"]);
const CHOICE_FIELD_TYPES = new Set<CustomRegistrationFieldType>(["dropdown", "multiple_choice", "checkboxes"]);
const CUSTOM_FIELD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const YES_NO_OPTIONS = ["No", "Yes"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeCustomFields(value: unknown): CustomRegistrationField[] {
  if (!Array.isArray(value)) return [];
  const allowedTypes = new Set<string>(CUSTOM_REGISTRATION_FIELD_TYPES);
  const ids = new Set<string>();

  return value.slice(0, 20).flatMap((raw, index) => {
    if (!isRecord(raw) || typeof raw.id !== "string" || !CUSTOM_FIELD_ID.test(raw.id) || ids.has(raw.id)) return [];
    if (typeof raw.type !== "string" || !allowedTypes.has(raw.type)) return [];
    if (typeof raw.label !== "string" || !raw.label.trim()) return [];
    ids.add(raw.id);

    const type = raw.type as CustomRegistrationFieldType;
    const options: string[] = [];
    const optionKeys = new Set<string>();
    if (Array.isArray(raw.options)) {
      for (const rawOption of raw.options) {
        if (typeof rawOption !== "string") continue;
        const option = rawOption.trim();
        const key = option.toLowerCase();
        if (!option || option.length > 100 || optionKeys.has(key) || options.length >= 30) continue;
        options.push(option);
        optionKeys.add(key);
      }
    }
    if ((CHOICE_FIELD_TYPES.has(type) && options.length < 2)) return [];

    return [{
      id: raw.id,
      type,
      label: raw.label.trim().slice(0, 80),
      hint: typeof raw.hint === "string" ? raw.hint.trim().slice(0, 180) : "",
      required: raw.required === true,
      options: type === "yes_no" ? [...YES_NO_OPTIONS] : CHOICE_FIELD_TYPES.has(type) ? options : [],
      order: typeof raw.order === "number" && Number.isInteger(raw.order) ? raw.order : index + 1,
    }];
  }).sort((a, b) => a.order - b.order);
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
    customFields: normalizeCustomFields(value.customFields),
  };
}
