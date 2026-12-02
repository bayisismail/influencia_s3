/** Participant categories (no dependencies, so client components can import it without pulling in zod). */
export const CATEGORIES = [
  { value: "entrepreneur", label: "Entrepreneurs" },
  { value: "corporate_professional", label: "Corporate Professional" },
  { value: "college_faculty", label: "College Faculty" },
  { value: "business_owner", label: "Business owners" },
  { value: "manager_leader", label: "Managers and Leaders" },
] as const;

export const LEGACY_CATEGORIES = [
  { value: "student", label: "Student" },
  { value: "general_public", label: "General public" },
] as const;

export const ALL_CATEGORIES = [...CATEGORIES, ...LEGACY_CATEGORIES] as const;
