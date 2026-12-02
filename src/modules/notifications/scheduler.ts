import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getNotificationAutomationSettings } from "./settings";
import { TEMPLATE_KEYS, type TemplateKey } from "./templates";
import { notify, type DeliveryChannel } from "./service";

const IST = "Asia/Kolkata";
const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: IST,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function localDateKey(date: Date): string {
  const parts = Object.fromEntries(dateFormatter.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function shiftDate(date: string, days: number) {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

export function scheduledKeysForDate(eventStartsAt: string, today: string, settings: {
  reminderDaysBefore: number;
  eventDayEnabled: boolean;
  postEventDaysAfter: number;
}): TemplateKey[] {
  const eventDay = localDateKey(new Date(eventStartsAt));
  const due: TemplateKey[] = [];
  if (shiftDate(eventDay, -settings.reminderDaysBefore) === today) due.push("event_reminder");
  if (settings.eventDayEnabled && eventDay === today) due.push("event_day");
  if (shiftDate(eventDay, settings.postEventDaysAfter) === today) due.push("post_event_thanks");
  return due;
}

async function dispatch(key: TemplateKey, editionId: string): Promise<{ attempted: number; failed: number }> {
  const db = createAdminClient();
  const { data: registrations, error } = await db.from("registrations")
    .select("id")
    .eq("edition_id", editionId)
    .eq("status", "confirmed")
    .limit(1000);
  if (error) throw error;
  if (!registrations?.length) return { attempted: 0, failed: 0 };

  const ids = registrations.map((registration) => registration.id);
  const { data: previous, error: previousError } = await db.from("notifications")
    .select("registration_id,channel")
    .in("registration_id", ids)
    .eq("template_key", key)
    .eq("status", "sent")
    .in("channel", ["email", "whatsapp"]);
  if (previousError) throw previousError;

  const sent = new Map<string, Set<DeliveryChannel>>();
  for (const attempt of previous ?? []) {
    if (!attempt.registration_id || (attempt.channel !== "email" && attempt.channel !== "whatsapp")) continue;
    const channels = sent.get(attempt.registration_id) ?? new Set<DeliveryChannel>();
    channels.add(attempt.channel);
    sent.set(attempt.registration_id, channels);
  }

  const pending = registrations.flatMap((registration) => {
    const completed = sent.get(registration.id) ?? new Set<DeliveryChannel>();
    const channels = (["email", "whatsapp"] as const).filter((channel) => !completed.has(channel));
    return channels.length ? [{ id: registration.id, channels: [...channels] }] : [];
  });
  let failed = 0;
  for (let i = 0; i < pending.length; i += 5) {
    const results = await Promise.all(pending.slice(i, i + 5).map((registration) =>
      notify(key, registration.id, {}, registration.channels),
    ));
    failed += results.filter((result) => !result.ok).length;
  }
  return { attempted: pending.length, failed };
}

export async function runScheduledNotifications(now = new Date()) {
  const settings = await getNotificationAutomationSettings();
  if (!settings.scheduledEnabled) return { enabled: false, attempted: 0, failed: 0 };

  const today = localDateKey(now);
  const { data: editions, error } = await createAdminClient().from("event_editions")
    .select("id,starts_at")
    .not("starts_at", "is", null)
    .neq("status", "draft");
  if (error) throw error;

  let attempted = 0, failed = 0;
  for (const edition of editions ?? []) {
    if (!edition.starts_at) continue;
    for (const key of scheduledKeysForDate(edition.starts_at, today, settings)) {
      if (!TEMPLATE_KEYS.includes(key)) continue;
      const result = await dispatch(key, edition.id);
      attempted += result.attempted;
      failed += result.failed;
    }
  }
  return { enabled: true, attempted, failed };
}
