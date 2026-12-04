import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  generateCertificatesPdf: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock("@/modules/content/media", () => ({ mediaUrl: vi.fn(() => null) }));
vi.mock("@/modules/certificates/pdf", () => ({
  canRenderName: vi.fn(() => true),
  generateCertificatesPdf: mocks.generateCertificatesPdf,
}));

import { renderCertificates, verifyCertificate } from "@/modules/certificates/service";

const certificate = {
  certificate_code: "CERT-AAAA-BBBB-CCCC-DDDD",
  revoked_at: null,
  template_id: null,
  registrations: {
    participants: { full_name: "tEsT pErSoN" },
    event_editions: {
      id: "edition-1",
      title: "Influencia",
      starts_at: null,
      venue_name: null,
      venue_city: null,
    },
  },
};

function query(result: unknown) {
  const q = {
    select: vi.fn(),
    in: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn(),
  };
  q.select.mockReturnValue(q);
  q.in.mockResolvedValue({ data: [result], error: null });
  q.eq.mockReturnValue(q);
  q.order.mockReturnValue(q);
  q.limit.mockReturnValue(q);
  q.maybeSingle.mockResolvedValue({ data: { id: "template-1", config: {} }, error: null });
  return q;
}

describe("certificate participant names", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const certQuery = query(certificate);
    certQuery.maybeSingle.mockResolvedValue({
      data: {
        ...certificate,
        registrations: {
          ...certificate.registrations,
          event_editions: { title: "Influencia", starts_at: null },
        },
      },
      error: null,
    });
    const templateQuery = query(null);
    mocks.createAdminClient.mockReturnValue({
      from: vi.fn((table: string) => table === "certificates" ? certQuery : templateQuery),
    });
    mocks.generateCertificatesPdf.mockResolvedValue(new Uint8Array([1]));
  });

  it("uses uppercase names in generated certificates", async () => {
    await renderCertificates([certificate.certificate_code]);

    expect(mocks.generateCertificatesPdf).toHaveBeenCalledWith([
      expect.objectContaining({ name: "TEST PERSON" }),
    ]);
  });

  it("returns uppercase names on the public verification view", async () => {
    await expect(verifyCertificate(certificate.certificate_code)).resolves.toMatchObject({
      name: "TEST PERSON",
    });
  });
});
