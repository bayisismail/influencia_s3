import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Availability, RegistrationRepository, StatusRecord } from "./service";

type StatusQueryRow = {
  id: string;
  edition_id: string;
  reference: string;
  status: string;
  scholarship_amount: number | string | null;
  scholarship_credit_amount?: number | string | null;
  participants: { full_name: string; email: string; mobile: string; whatsapp: string | null; organization: string | null; designation: string | null; city: string | null };
  event_editions: { title: string; starts_at: string | null; venue_name: string | null; venue_city: string | null; whatsapp_group_url: string | null };
  payments: { status: string; created_at: string }[] | null;
};

/** Supabase-backed repository. Service-role client: only reachable through vetted server actions. */
export const supabaseRegistrationRepository: RegistrationRepository = {
  async getAvailability(code): Promise<Availability | null> {
    const db = createAdminClient();
    const { data: ed, error } = await db.from("event_editions")
      .select("id, capacity, waitlist_enabled, registration_open, registration_deadline").eq("code", code).maybeSingle();
    if (error) throw error;
    if (!ed) return null;
    const { count, error: e2 } = await db.from("registrations").select("id", { count: "exact", head: true })
      .eq("edition_id", ed.id).eq("status", "confirmed");
    if (e2) throw e2;
    return { registrationOpen: ed.registration_open, confirmed: count ?? 0, capacity: ed.capacity, waitlistEnabled: ed.waitlist_enabled, deadline: ed.registration_deadline };
  },

  async register(code, data) {
    const db = createAdminClient();
    const { data: rows, error } = await db.rpc("register_for_edition", { p_edition_code: code, p_data: data });
    if (error) throw new Error(error.message);
    const row = Array.isArray(rows) ? rows[0] : rows;
    return { registrationId: row.registration_id, reference: row.reference };
  },

  async findForStatus(reference): Promise<StatusRecord | null> {
    const db = createAdminClient();
    const selection = "id,edition_id,reference,status,scholarship_amount,scholarship_credit_amount,participants(full_name,email,mobile,whatsapp,organization,designation,city),event_editions(title,starts_at,venue_name,venue_city,whatsapp_group_url),payments(status,created_at)";
    const { data, error } = await db.from("registrations")
      .select(selection)
      .eq("reference", reference).maybeSingle();
    let record: StatusQueryRow | null;
    if (error) {
      const missingCreditColumn = ["42703", "PGRST204"].includes(error.code) && error.message.includes("scholarship_credit_amount");
      if (!missingCreditColumn) throw error;
      const fallback = await db.from("registrations")
        .select("id,edition_id,reference,status,scholarship_amount,participants(full_name,email,mobile,whatsapp,organization,designation,city),event_editions(title,starts_at,venue_name,venue_city,whatsapp_group_url),payments(status,created_at)")
        .eq("reference", reference).maybeSingle();
      if (fallback.error) throw fallback.error;
      record = fallback.data as unknown as StatusQueryRow | null;
    } else {
      record = data as unknown as StatusQueryRow | null;
    }
    if (!record) return null;
    const p = record.participants;
    const e = record.event_editions;
    const pays = (record.payments ?? []).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { registrationId: record.id, editionId: record.edition_id, reference: record.reference, status: record.status, fullName: p.full_name, email: p.email, mobile: p.mobile, whatsapp: p.whatsapp,
      organization: p.organization, designation: p.designation, city: p.city,
      editionTitle: e.title, eventDate: e.starts_at, venueName: e.venue_name, venueCity: e.venue_city,
      whatsappGroupUrl: e.whatsapp_group_url, paymentStatus: pays[0]?.status ?? null,
      scholarshipAmount: Number(record.scholarship_amount ?? 0), scholarshipCreditDue: Number(record.scholarship_credit_amount ?? 0) };
  },
};
