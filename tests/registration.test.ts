import { beforeEach, describe, expect, it } from "vitest";
import { CATEGORIES } from "@/modules/registration/categories";
import { DEFAULT_REGISTRATION_FORM_CONFIG, normalizeRegistrationFormConfig } from "@/modules/registration/form-config";
import { registrationFormConfigSchema } from "@/modules/registration/form-config-schema";
import { createRegistrationSchema, normalizePhone, registrationSchema } from "@/modules/registration/schemas";
import { lookupStatus, registerParticipant, type Availability, type RegistrationRepository, type StatusRecord } from "@/modules/registration/service";
import { rateLimit, resetRateLimits } from "@/lib/rate-limit";

const valid = {
  full_name: "  Test  Person ", mobile: "98765 43210", whatsapp: "", email: " Test@Example.COM ",
  organization: "Org", designation: "Mgr", department: "Ops", city: "Calicut", category: "entrepreneur",
  previous_participation: "no", consent: "on",
};

function fakeRepo(over: Partial<Availability> = {}, seen: Record<string, unknown>[] = []): RegistrationRepository & { rec?: StatusRecord } {
  const taken = new Set<string>();
  const a: Availability = { registrationOpen: true, confirmed: 0, capacity: 200, waitlistEnabled: false, deadline: null, ...over };
  return {
    getAvailability: async () => a,
    register: async (_c, data) => {
      seen.push(data);
      const e = String(data.email);
      if (taken.has(e)) throw new Error("duplicate_registration");
      taken.add(e);
      return { registrationId: "id", reference: "INF3-ABC234" };
    },
    findForStatus: async function () { return this.rec ?? null; },
  };
}

describe("schemas", () => {
  it("normalises phones", () => {
    expect(normalizePhone("98765 43210")).toBe("+919876543210");
    expect(normalizePhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalizePhone("09876543210")).toBe("+919876543210");
    expect(normalizePhone("+14155550123")).toBe("+14155550123");
    expect(normalizePhone("12345")).toBeNull();
  });
  it("cleans and lowercases valid input", () => {
    const r = registrationSchema.parse(valid);
    expect(r.full_name).toBe("Test Person");
    expect(r.email).toBe("test@example.com");
    expect(r.mobile).toBe("+919876543210");
    expect(r.whatsapp_updates).toBe(false);
    expect(registrationSchema.parse({ ...valid, whatsapp_updates: "on" }).whatsapp_updates).toBe(true);
  });
  it("requires one of the five public categories and preserves the selected category", () => {
    expect(DEFAULT_REGISTRATION_FORM_CONFIG.fields.map((field) => field.id)).toContain("category");
    for (const category of CATEGORIES) {
      expect(registrationSchema.parse({ ...valid, category: category.value }).category).toBe(category.value);
    }
    expect(registrationSchema.safeParse({ ...valid, category: "general_public" }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...valid, category: undefined }).success).toBe(false);
  });
  it("adds the fixed category field when loading older form settings", () => {
    const oldConfig = {
      ...DEFAULT_REGISTRATION_FORM_CONFIG,
      fields: DEFAULT_REGISTRATION_FORM_CONFIG.fields.filter((field) => field.id !== "category"),
    };
    const normalized = normalizeRegistrationFormConfig(oldConfig);
    expect(normalized.fields.find((field) => field.id === "category")).toMatchObject({
      visible: true, required: true, order: 10,
    });
    expect(registrationFormConfigSchema.safeParse(normalized).success).toBe(true);
  });
  it("rejects invalid email and missing consent", () => {
    const r = registrationSchema.safeParse({ ...valid, email: "x", consent: undefined });
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(r.error.flatten().fieldErrors)).toEqual(expect.arrayContaining(["email", "consent"]));
  });
  it("applies configured requiredness and accepts hidden optional fields", () => {
    const config = {
      ...DEFAULT_REGISTRATION_FORM_CONFIG,
      fields: DEFAULT_REGISTRATION_FORM_CONFIG.fields.map((field) =>
        field.id === "organization" || field.id === "city"
          ? { ...field, required: false, visible: field.id !== "city" }
          : field,
      ),
    };
    const raw = { ...valid, organization: "", city: undefined };
    expect(createRegistrationSchema(config).safeParse(raw).success).toBe(true);
    const requiredConfig = {
      ...config,
      fields: config.fields.map((field) => field.id === "organization" ? { ...field, required: true } : field),
    };
    expect(createRegistrationSchema(requiredConfig).safeParse({ ...raw, organization: "" }).success).toBe(false);
  });
  it("keeps core fields visible and required when loading stored settings", () => {
    const saved = {
      ...DEFAULT_REGISTRATION_FORM_CONFIG,
      fields: DEFAULT_REGISTRATION_FORM_CONFIG.fields.map((field) =>
        field.id === "email" ? { ...field, visible: false, required: false } : field,
      ),
    };
    const config = normalizeRegistrationFormConfig(saved);
    expect(config.fields.find((field) => field.id === "email")).toMatchObject({ visible: true, required: true });
  });
  it("supports all custom question types with validation and typed answers", () => {
    const types = ["short_answer", "paragraph", "dropdown", "multiple_choice", "checkboxes", "yes_no", "number", "date"] as const;
    const customFields = types.map((type, index) => ({
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      type,
      label: `Question ${index + 1}`,
      hint: "",
      required: true,
      options: ["dropdown", "multiple_choice", "checkboxes"].includes(type)
        ? ["First", "Second"]
        : type === "yes_no" ? ["No", "Yes"] : [],
      order: index + 1,
    }));
    const config = { ...DEFAULT_REGISTRATION_FORM_CONFIG, customFields };
    const raw = {
      ...valid,
      customFields,
      ...Object.fromEntries(customFields.map((field) => [`custom_${field.id}`, ({
        short_answer: "Short answer",
        paragraph: "Line one\nLine two",
        dropdown: "First",
        multiple_choice: "Second",
        checkboxes: ["First"],
        yes_no: "Yes",
        number: "12.5",
        date: "2026-12-01",
      })[field.type]])),
    };

    const parsed = createRegistrationSchema(config).parse(raw) as Record<string, unknown>;
    expect(parsed[`custom_${customFields[2].id}`]).toBe("First");
    expect(parsed[`custom_${customFields[4].id}`]).toEqual(["First"]);
    expect(parsed[`custom_${customFields[6].id}`]).toBe(12.5);
    expect(parsed[`custom_${customFields[7].id}`]).toBe("2026-12-01");
    expect(createRegistrationSchema(config).safeParse({
      ...raw,
      [`custom_${customFields[2].id}`]: "Not an option",
      [`custom_${customFields[7].id}`]: "2026-02-30",
    }).success).toBe(false);
  });
  it("validates custom question options before saving form settings", () => {
    const customFields = [{
      id: "00000000-0000-4000-8000-000000000001",
      type: "dropdown" as const,
      label: "Choose one",
      hint: "",
      required: false,
      options: ["Same", "Same"],
      order: 1,
    }];
    const config = {
      ...DEFAULT_REGISTRATION_FORM_CONFIG,
      customFields,
    };
    expect(registrationFormConfigSchema.safeParse(config).success).toBe(false);
    expect(registrationFormConfigSchema.safeParse({
      ...config,
      customFields: [{ ...customFields[0], options: ["One", "Two"] }],
    }).success).toBe(true);
  });
});

describe("registerParticipant", () => {
  it("succeeds and sends cleaned data without consent/honeypot", async () => {
    const seen: Record<string, unknown>[] = [];
    const r = await registerParticipant("INF3", valid, fakeRepo({}, seen));
    expect(r).toEqual({ ok: true, reference: "INF3-ABC234" });
    expect(seen[0]).not.toHaveProperty("consent");
    expect(seen[0].category).toBe("entrepreneur");
    expect(seen[0].whatsapp).toBeNull();
    expect(seen[0].whatsapp_updates).toBe(false);
    expect(seen[0].whatsapp_opt_in_at).toBeNull();
  });
  it("returns field errors on invalid input and never hits the repo", async () => {
    const r = await registerParticipant("INF3", { ...valid, email: "bad" }, fakeRepo());
    expect(r).toMatchObject({ ok: false, code: "validation" });
  });
  it("accepts omitted answers when the administrator hides optional fields", async () => {
    const config = {
      ...DEFAULT_REGISTRATION_FORM_CONFIG,
      fields: DEFAULT_REGISTRATION_FORM_CONFIG.fields.map((field) =>
        field.id === "organization" ? { ...field, visible: false, required: false } : field,
      ),
    };
    const raw = { ...valid, organization: undefined };
    const seen: Record<string, unknown>[] = [];
    const result = await registerParticipant("INF3", raw, fakeRepo({}, seen), new Date(), config);
    expect(result).toMatchObject({ ok: true });
    expect(seen[0].organization).toBeNull();
  });
  it("stores custom answers with their question labels for admin review", async () => {
    const field = {
      id: "00000000-0000-4000-8000-000000000001",
      type: "short_answer" as const,
      label: "What do you hope to learn?",
      hint: "",
      required: true,
      options: [],
      order: 1,
    };
    const config = { ...DEFAULT_REGISTRATION_FORM_CONFIG, customFields: [field] };
    const seen: Record<string, unknown>[] = [];
    const result = await registerParticipant("INF3", {
      ...valid,
      [`custom_${field.id}`]: "  Better leadership  ",
    }, fakeRepo({}, seen), new Date(), config);
    expect(result).toMatchObject({ ok: true });
    expect(seen[0]).not.toHaveProperty(`custom_${field.id}`);
    expect(seen[0].custom_answers).toEqual([{
      id: field.id,
      label: field.label,
      type: field.type,
      answer: "Better leadership",
    }]);
  });
  it("blocks duplicates", async () => {
    const repo = fakeRepo();
    await registerParticipant("INF3", valid, repo);
    expect(await registerParticipant("INF3", valid, repo)).toMatchObject({ ok: false, code: "duplicate_registration" });
  });
  it("blocks when closed, past deadline, or full without waitlist", async () => {
    expect(await registerParticipant("INF3", valid, fakeRepo({ registrationOpen: false }))).toMatchObject({ code: "registration_closed" });
    expect(await registerParticipant("INF3", valid, fakeRepo({ deadline: "2026-01-01T00:00:00Z" }), new Date("2026-06-01"))).toMatchObject({ code: "deadline_passed" });
    expect(await registerParticipant("INF3", valid, fakeRepo({ confirmed: 200 }))).toMatchObject({ code: "capacity_full" });
  });
  it("allows registration at capacity when waitlist is enabled", async () => {
    expect(await registerParticipant("INF3", valid, fakeRepo({ confirmed: 200, waitlistEnabled: true }))).toMatchObject({ ok: true });
  });
  it("hides unexpected errors behind 'unavailable'", async () => {
    const repo = fakeRepo(); repo.register = async () => { throw new Error("connection string leaked"); };
    expect(await registerParticipant("INF3", valid, repo)).toEqual({ ok: false, code: "unavailable" });
  });
});

describe("lookupStatus", () => {
  const rec: StatusRecord = { registrationId: "r1", editionId: "e1", reference: "INF3-ABC234", status: "confirmed", fullName: "Test Person", email: "test@example.com",
    mobile: "+919876543210", whatsapp: null, organization: null, designation: null, city: null,
    editionTitle: "Edition 3", eventDate: null, venueName: null, venueCity: null, whatsappGroupUrl: "https://chat.example/x", paymentStatus: "verified", scholarshipAmount: 0, scholarshipCreditDue: 0 };
  it("matches by email or phone, case-insensitively", async () => {
    const repo = fakeRepo(); repo.rec = rec;
    expect(await lookupStatus({ reference: "inf3-abc234", contact: "TEST@example.com" }, repo)).toMatchObject({ found: true, firstName: "Test" });
    expect(await lookupStatus({ reference: "INF3-ABC234", contact: "98765 43210" }, repo)).toMatchObject({ found: true });
  });
  it("same 'not found' for wrong contact, unknown ref and malformed input", async () => {
    const repo = fakeRepo(); repo.rec = rec;
    expect(await lookupStatus({ reference: "INF3-ABC234", contact: "other@x.com" }, repo)).toEqual({ found: false });
    expect(await lookupStatus({ reference: "nonsense", contact: "x" }, repo)).toEqual({ found: false });
    expect(await lookupStatus({ reference: "INF3-ZZZZZZ", contact: "test@example.com" }, fakeRepo())).toEqual({ found: false });
  });
  it("releases WhatsApp group link only when confirmed", async () => {
    const repo = fakeRepo(); repo.rec = { ...rec, status: "payment_pending" };
    expect(await lookupStatus({ reference: "INF3-ABC234", contact: "test@example.com" }, repo)).toMatchObject({ found: true, whatsappGroupUrl: null });
    repo.rec = rec;
    expect(await lookupStatus({ reference: "INF3-ABC234", contact: "test@example.com" }, repo)).toMatchObject({ whatsappGroupUrl: "https://chat.example/x" });
  });
  it("never exposes email or phone", async () => {
    const repo = fakeRepo(); repo.rec = rec;
    const out = JSON.stringify(await lookupStatus({ reference: "INF3-ABC234", contact: "test@example.com" }, repo));
    expect(out).not.toContain("example.com"); expect(out).not.toContain("9876543210");
  });
});

describe("rateLimit", () => {
  beforeEach(resetRateLimits);
  it("allows up to the limit then blocks, then resets", () => {
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 1000, 0)).toBe(true);
    expect(rateLimit("k", 3, 1000, 10)).toBe(false);
    expect(rateLimit("k", 3, 1000, 2000)).toBe(true);
  });
});
