/** Participant categories (no dependencies, so client components can import it without pulling in zod). */
export const CATEGORIES = [
  { value: "entrepreneur", label: "Entrepreneur" },
  { value: "corporate_professional", label: "Corporate professional" },
  { value: "college_faculty", label: "College faculty" },
  { value: "business_owner", label: "Business owner" },
  { value: "manager_leader", label: "Manager / leader" },
] as const;

export const LEGACY_CATEGORIES = [
  { value: "student", label: "Student" },
  { value: "general_public", label: "General public" },
] as const;

export const ALL_CATEGORIES = [...CATEGORIES, ...LEGACY_CATEGORIES] as const;
