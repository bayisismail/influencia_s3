import { z } from "zod";
import { REGISTRATION_FORM_FIELDS } from "./form-config";

const fieldSchema = z.object({
  id: z.enum([
    "full_name", "email", "mobile", "whatsapp", "organization",
    "designation", "department", "city", "category", "previous_participation",
  ]),
  label: z.string().trim().min(1).max(80),
  hint: z.string().trim().max(180),
  required: z.boolean(),
  visible: z.boolean(),
  order: z.number().int().min(1).max(REGISTRATION_FORM_FIELDS.length),
});

export const registrationFormConfigSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10).max(1200),
  submitLabel: z.string().trim().min(2).max(50),
  fields: z.array(fieldSchema).length(REGISTRATION_FORM_FIELDS.length),
}).superRefine((config, ctx) => {
  const ids = new Set(config.fields.map((field) => field.id));
  const orders = new Set(config.fields.map((field) => field.order));
  if (ids.size !== REGISTRATION_FORM_FIELDS.length) {
    ctx.addIssue({ code: "custom", path: ["fields"], message: "Every registration field must appear once." });
  }
  if (orders.size !== config.fields.length) {
    ctx.addIssue({ code: "custom", path: ["fields"], message: "Each field must have a unique position." });
  }

  for (const definition of REGISTRATION_FORM_FIELDS) {
    const field = config.fields.find((item) => item.id === definition.id);
    if (!field) continue;
    if (definition.locked && (!field.visible || !field.required)) {
      ctx.addIssue({ code: "custom", path: ["fields"], message: `${definition.label} must stay visible and required.` });
    }
    if (!field.visible && field.required) {
      ctx.addIssue({ code: "custom", path: ["fields"], message: "Hidden fields cannot be required." });
    }
  }
});
