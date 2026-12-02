import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { TEMPLATE_KEYS, type TemplateKey } from "./templates";

export interface NotificationAutomationSettings {
  scheduledEnabled: boolean;
  reminderDaysBefore: number;
  eventDayEnabled: boolean;
  postEventDaysAfter: number;
  templateLanguage: string;
  whatsappTemplates: Record<TemplateKey, string>;
}

export const DEFAULT_NOTIFICATION_AUTOMATION: NotificationAutomationSettings = {
  scheduledEnabled: true,
  reminderDaysBefore: 1,
  eventDayEnabled: true,
  postEventDaysAfter: 1,
  templateLanguage: "en",
  whatsappTemplates: Object.fromEntries(TEMPLATE_KEYS.map((key) => [key, key])) as Record<TemplateKey, string>,
};

export async function getNotificationAutomationSettings(): Promise<NotificationAutomationSettings> {
  const { data, error } = await createAdminClient()
    .from("site_settings")
    .select("value")
    .eq("key", "notification_automation")
    .maybeSingle();
  if (error) throw error;

  const saved = data?.value && typeof data.value === "object" && !Array.isArray(data.value)
    ? data.value as Partial<NotificationAutomationSettings>
    : {};
  const savedTemplates: Partial<Record<TemplateKey, string>> =
    saved.whatsappTemplates && typeof saved.whatsappTemplates === "object"
      ? saved.whatsappTemplates as Partial<Record<TemplateKey, string>>
      : {};
  return {
    scheduledEnabled: saved.scheduledEnabled ?? DEFAULT_NOTIFICATION_AUTOMATION.scheduledEnabled,
    reminderDaysBefore: saved.reminderDaysBefore ?? DEFAULT_NOTIFICATION_AUTOMATION.reminderDaysBefore,
    eventDayEnabled: saved.eventDayEnabled ?? DEFAULT_NOTIFICATION_AUTOMATION.eventDayEnabled,
    postEventDaysAfter: saved.postEventDaysAfter ?? DEFAULT_NOTIFICATION_AUTOMATION.postEventDaysAfter,
    templateLanguage: saved.templateLanguage ?? DEFAULT_NOTIFICATION_AUTOMATION.templateLanguage,
    whatsappTemplates: Object.fromEntries(TEMPLATE_KEYS.map((key) => [
      key,
      savedTemplates[key] ?? DEFAULT_NOTIFICATION_AUTOMATION.whatsappTemplates[key],
    ])) as Record<TemplateKey, string>,
  };
}
