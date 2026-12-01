import { NextResponse } from "next/server";
import { ForbiddenError, requirePermission } from "@/lib/auth";
import { logWhatsAppOpened, whatsappLink } from "@/modules/notifications/service";
import { TEMPLATE_KEYS } from "@/modules/notifications/templates";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const keyParam = new URL(request.url).searchParams.get("key");
  const key = TEMPLATE_KEYS.find((candidate) => candidate === keyParam);
  if (!UUID.test(id) || !key) return new Response("Not found", { status: 404 });

  try {
    await requirePermission("participants.write");
  } catch (error) {
    if (error instanceof ForbiddenError) return new Response("Forbidden", { status: 403 });
    throw error;
  }

  const link = await whatsappLink(key, id);
  if (!link || !link.startsWith("https://wa.me/")) return new Response("WhatsApp contact unavailable", { status: 404 });

  const logged = await logWhatsAppOpened(id, key);
  if (!logged.ok) {
    return new Response("Could not record the WhatsApp link opening. The WhatsApp link was not opened; please retry.", { status: 503 });
  }

  return NextResponse.redirect(link, { status: 303, headers: { "Cache-Control": "no-store" } });
}
