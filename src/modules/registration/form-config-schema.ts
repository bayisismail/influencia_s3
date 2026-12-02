import { z } from "zod";
import { CUSTOM_REGISTRATION_FIELD_TYPES, REGISTRATION_FORM_FIELDS } from "./form-config";

const fieldSchema = z.object({
  id: z.enum([
    "full_name", "email", "mobile", "whatsapp", "organization",
    "designation", "department", "city", "previous_participation", "category",
  ]),
  label: z.string().trim().min(1).max(80),
  hint: z.string().trim().max(180),
  required: z.boolean(),
  visible: z.boolean(),
  order: z.number().int().min(1).max(REGISTRATION_FORM_FIELDS.length),
});

const customFieldSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i),
  type: z.enum(CUSTOM_REGISTRATION_FIELD_TYPES),
  label: z.string().trim().min(1).max(80),
  hint: z.string().trim().max(180),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(100)).max(30),
  order: z.number().int().min(1).max(20),
});

export const registrationFormConfigSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10).max(1200),
  submitLabel: z.string().trim().min(2).max(50),
  fields: z.array(fieldSchema).length(REGISTRATION_FORM_FIELDS.length),
  customFields: z.array(customFieldSchema).max(20).default([]),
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

  const customIds = new Set(config.customFields.map((field) => field.id));
  const customOrders = new Set(config.customFields.map((field) => field.order));
  if (customIds.size !== config.customFields.length) {
    ctx.addIssue({ code: "custom", path: ["customFields"], message: "Custom question IDs must be unique." });
  }
  if (customOrders.size !== config.customFields.length) {
    ctx.addIssue({ code: "custom", path: ["customFields"], message: "Custom questions must have unique positions." });
  }

  for (const [index, field] of config.customFields.entries()) {
    const optionSet = new Set(field.options.map((option) => option.toLowerCase()));
    if (optionSet.size !== field.options.length) {
      ctx.addIssue({ code: "custom", path: ["customFields", index, "options"], message: "Answer options must be unique." });
    }

    if (["dropdown", "multiple_choice", "checkboxes"].includes(field.type)) {
      if (field.options.length < 2) {
        ctx.addIssue({ code: "custom", path: ["customFields", index, "options"], message: "Add at least two answer options." });
      }
    } else if (field.type === "yes_no") {
      if (field.options.length !== 2 || field.options[0] !== "No" || field.options[1] !== "Yes") {
        ctx.addIssue({ code: "custom", path: ["customFields", index, "options"], message: "Yes/No questions use the fixed No and Yes options." });
      }
    } else if (field.options.length > 0) {
      ctx.addIssue({ code: "custom", path: ["customFields", index, "options"], message: "This question type does not use answer options." });
    }
  }
});
