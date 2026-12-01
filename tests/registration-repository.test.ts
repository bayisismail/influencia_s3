import { beforeEach, describe, expect, it, vi } from "vitest";

const { createAdminClient } = vi.hoisted(() => ({ createAdminClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient }));

import { supabaseRegistrationRepository } from "@/modules/registration/repository";

function resultQuery(result: { data: unknown; error: { code: string; message: string } | null }) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue(result),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

describe("status registration repository", () => {
  beforeEach(() => vi.clearAllMocks());

  it("retries without the credit column when the migration is not installed", async () => {
    const row = {
      id: "registration-1",
      edition_id: "edition-1",
      reference: "INF3-ABC234",
      status: "confirmed",
      scholarship_amount: 250,
      participants: {
        full_name: "Test Person", email: "test@example.com", mobile: "+919876543210", whatsapp: null,
        organization: null, designation: null, city: null,
      },
      event_editions: {
        title: "Edition 3", starts_at: null, venue_name: null, venue_city: null, whatsapp_group_url: null,
      },
      payments: [],
    };
    const first = resultQuery({ data: null, error: { code: "42703", message: "column scholarship_credit_amount does not exist" } });
    const fallback = resultQuery({ data: row, error: null });
    createAdminClient.mockReturnValue({
      from: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(fallback),
    });

    await expect(supabaseRegistrationRepository.findForStatus("INF3-ABC234")).resolves.toMatchObject({
      reference: "INF3-ABC234",
      scholarshipAmount: 250,
      scholarshipCreditDue: 0,
    });
    expect(first.select).toHaveBeenCalledWith(expect.stringContaining("scholarship_credit_amount"));
    expect(fallback.select).toHaveBeenCalledWith(expect.not.stringContaining("scholarship_credit_amount"));
  });

  it("still reports unrelated database failures", async () => {
    const failure = { code: "42501", message: "permission denied" };
    const query = resultQuery({ data: null, error: failure });
    const from = vi.fn().mockReturnValue(query);
    createAdminClient.mockReturnValue({ from });

    await expect(supabaseRegistrationRepository.findForStatus("INF3-ABC234")).rejects.toEqual(failure);
    expect(from).toHaveBeenCalledTimes(1);
  });
});
