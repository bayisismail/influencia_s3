import { runScheduledNotifications } from "@/modules/notifications/scheduler";

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "cron_not_configured" }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "forbidden" }, { status: 401 });
  }

  const result = await runScheduledNotifications();
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
