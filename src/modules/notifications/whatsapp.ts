export interface WhatsAppTemplateMessage {
  to: string;
  templateName: string;
  language: string;
  text: string;
  image?: Uint8Array;
}

export type WhatsAppResult = { ok: true; messageId: string | null } | { ok: false; error: string };

export function whatsappConfigured(env: Record<string, string | undefined> = process.env) {
  return Boolean(
    env.WHATSAPP_ACCESS_TOKEN &&
    env.WHATSAPP_PHONE_NUMBER_ID &&
    env.WHATSAPP_GRAPH_API_VERSION &&
    /^v\d+\.\d+$/.test(env.WHATSAPP_GRAPH_API_VERSION),
  );
}

export async function sendWhatsAppTemplate(
  message: WhatsAppTemplateMessage,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<WhatsAppResult> {
  if (!whatsappConfigured(env)) return { ok: false, error: "whatsapp_not_configured" };
  const phoneId = env.WHATSAPP_PHONE_NUMBER_ID!;
  if (!/^\d+$/.test(phoneId)) return { ok: false, error: "whatsapp_invalid_phone_id" };

  const to = message.to.replace(/\D/g, "");
  if (!/^\d{8,15}$/.test(to)) return { ok: false, error: "invalid_whatsapp_recipient" };
  if (!/^[a-z0-9_]{1,512}$/.test(message.templateName)) return { ok: false, error: "invalid_whatsapp_template" };
  if (!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(message.language)) return { ok: false, error: "invalid_whatsapp_language" };
  if (!message.text.trim() || message.text.length > 1024) return { ok: false, error: "invalid_whatsapp_message" };
  if (message.image && (!message.image.byteLength || message.image.byteLength > 5 * 1024 * 1024)) {
    return { ok: false, error: "invalid_whatsapp_image" };
  }

  try {
    const components: Record<string, unknown>[] = [];
    if (message.image) {
      const imageBuffer = new Uint8Array(message.image.byteLength);
      imageBuffer.set(message.image);
      const form = new FormData();
      form.set("messaging_product", "whatsapp");
      form.set("file", new Blob([imageBuffer.buffer], { type: "image/png" }), "registration-ticket.png");
      const mediaResponse = await fetchImpl(
        `https://graph.facebook.com/${env.WHATSAPP_GRAPH_API_VERSION}/${phoneId}/media`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` },
          body: form,
        },
      );
      if (!mediaResponse.ok) {
        let code: number | undefined;
        try {
          const result = await mediaResponse.json() as { error?: { code?: number } };
          code = result.error?.code;
        } catch {
          // The provider may return a non-JSON response for transport errors.
        }
        return { ok: false, error: `whatsapp_media_${mediaResponse.status}${code ? `_${code}` : ""}` };
      }
      const media = await mediaResponse.json() as { id?: string };
      if (!media.id) return { ok: false, error: "whatsapp_media_invalid_response" };
      components.push({
        type: "header",
        parameters: [{ type: "image", image: { id: media.id } }],
      });
    }
    components.push({
      type: "body",
      parameters: [{ type: "text", text: message.text }],
    });

    const response = await fetchImpl(
      `https://graph.facebook.com/${env.WHATSAPP_GRAPH_API_VERSION}/${phoneId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: {
            name: message.templateName,
            language: { code: message.language },
            components,
          },
        }),
      },
    );
    if (!response.ok) {
      let code: number | undefined;
      try {
        const result = await response.json() as { error?: { code?: number } };
        code = result.error?.code;
      } catch {
        // The provider may return a non-JSON response for transport errors.
      }
      return { ok: false, error: `whatsapp_provider_${response.status}${code ? `_${code}` : ""}` };
    }

    let messageId: string | null = null;
    try {
      const result = await response.json() as { messages?: { id?: string }[] };
      messageId = result.messages?.[0]?.id ?? null;
    } catch {
      // A successful HTTP response is accepted even if the optional ID is absent.
    }
    return { ok: true, messageId };
  } catch {
    return { ok: false, error: "whatsapp_network" };
  }
}
