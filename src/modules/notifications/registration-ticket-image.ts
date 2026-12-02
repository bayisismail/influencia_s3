import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import sharp from "sharp";

export interface RegistrationTicketImageData {
  name: string;
  reference: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
  qrPng: Uint8Array;
  confirmed: boolean;
}

function wrap(value: string, maxChars: number, maxLines: number) {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > maxChars) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines);
    clipped[maxLines - 1] = `${clipped[maxLines - 1].slice(0, maxChars - 1)}…`;
    return clipped;
  }
  return lines.length ? lines : ["To be announced"];
}

function textLines(lines: string[], fontSize: number, lineHeight: number) {
  return {
    type: "div",
    props: {
      style: { display: "flex", flexDirection: "column" },
      children: lines.map((line) => ({
        type: "div",
        props: {
          style: { fontSize, lineHeight: `${lineHeight}px`, color: "#ffffff" },
          children: line,
        },
      })),
    },
  };
}

function label(text: string, marginTop = 0) {
  return {
    type: "div",
    props: {
      style: {
        marginTop,
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: "2.5px",
        color: "#dc9aa5",
      },
      children: text,
    },
  };
}

/**
 * Renders via next/og (Satori + bundled Noto Sans) so text never turns into tofu
 * boxes on serverless Linux runtimes that lack system fonts for sharp/librsvg.
 */
export async function generateRegistrationTicketImage(data: RegistrationTicketImageData): Promise<Buffer> {
  const eventTitle = wrap(data.eventTitle, 33, 2);
  const venue = wrap(data.venue, 36, 2);
  const name = wrap(data.name, 28, 2);
  const status = data.confirmed
    ? "SEAT CONFIRMED"
    : "REGISTRATION RECEIVED · PAYMENT / APPROVAL PENDING";
  const heading = data.confirmed ? "CONFIRMED REGISTRATION TICKET" : "REGISTRATION ACKNOWLEDGEMENT";
  const qrNote = data.confirmed
    ? "Show your personal QR code at the registration desk."
    : "Check-in QR becomes valid after approval and payment verification.";
  const ticketNote = data.confirmed
    ? "This ticket is for your confirmed seat."
    : "This acknowledgement is not an entry pass.";

  const element = {
    type: "div",
    props: {
      style: {
        width: 1280,
        height: 720,
        display: "flex",
        position: "relative",
        background: "linear-gradient(135deg, #21171a 0%, #09090b 100%)",
        fontFamily: "sans-serif",
      },
      children: [
        {
          type: "div",
          props: {
            style: {
              width: 16,
              height: 720,
              background: "linear-gradient(90deg, #a90f2d 0%, #df2444 100%)",
            },
          },
        },
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              width: 586,
              height: 720,
              padding: "56px 24px 64px 48px",
            },
            children: [
              {
                type: "div",
                props: {
                  style: { display: "flex", flexDirection: "column" },
                  children: [
                    {
                      type: "div",
                      props: {
                        style: { fontSize: 24, fontWeight: 700, letterSpacing: "7px", color: "#ffffff" },
                        children: "INFLUENCIA",
                      },
                    },
                    {
                      type: "div",
                      props: {
                        style: { marginTop: 14, fontSize: 17, fontWeight: 700, letterSpacing: "3px", color: "#ef4660" },
                        children: heading,
                      },
                    },
                    label("EVENT", 56),
                    {
                      type: "div",
                      props: {
                        style: { marginTop: 12, display: "flex", flexDirection: "column" },
                        children: textLines(eventTitle, 34, 42),
                      },
                    },
                    label("DATE & TIME", 36),
                    {
                      type: "div",
                      props: {
                        style: { marginTop: 10, fontSize: 22, color: "#ffffff" },
                        children: data.eventDate,
                      },
                    },
                    label("VENUE", 34),
                    {
                      type: "div",
                      props: {
                        style: { marginTop: 10, display: "flex", flexDirection: "column" },
                        children: textLines(venue, 20, 29),
                      },
                    },
                  ],
                },
              },
              {
                type: "div",
                props: {
                  style: { fontSize: 13, letterSpacing: "1.5px", color: "#a8a2a4" },
                  children: "KEEP THIS IMAGE AND YOUR REFERENCE FOR YOUR RECORDS",
                },
              },
            ],
          },
        },
        {
          type: "div",
          props: {
            style: {
              position: "absolute",
              left: 650,
              top: 54,
              width: 570,
              height: 612,
              borderRadius: 22,
              backgroundColor: "#171619",
              border: "2px solid #63202e",
              display: "flex",
              flexDirection: "column",
              padding: "42px 44px 36px 46px",
            },
            children: [
              label("DELEGATE NAME"),
              {
                type: "div",
                props: {
                  style: { marginTop: 12, display: "flex", flexDirection: "column" },
                  children: textLines(name, 29, 36),
                },
              },
              label("REGISTRATION REFERENCE", 28),
              {
                type: "div",
                props: {
                  style: { marginTop: 10, fontSize: 27, fontWeight: 700, color: "#ffffff" },
                  children: data.reference,
                },
              },
              {
                type: "div",
                props: {
                  style: {
                    position: "absolute",
                    left: 196,
                    top: 270,
                    width: 232,
                    height: 232,
                    borderRadius: 12,
                    backgroundColor: "#ffffff",
                  },
                },
              },
              {
                type: "div",
                props: {
                  style: {
                    marginTop: "auto",
                    display: "flex",
                    flexDirection: "column",
                  },
                  children: [
                    {
                      type: "div",
                      props: {
                        style: { fontSize: 14, fontWeight: 700, letterSpacing: "1.5px", color: "#ef4660" },
                        children: status,
                      },
                    },
                    {
                      type: "div",
                      props: {
                        style: { marginTop: 10, fontSize: 13, color: "#dedadd" },
                        children: qrNote,
                      },
                    },
                    {
                      type: "div",
                      props: {
                        style: { marginTop: 4, fontSize: 13, color: "#dedadd" },
                        children: ticketNote,
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      ],
    },
  } as unknown as ReactElement;

  const basePng = Buffer.from(
    await new ImageResponse(element, { width: 1280, height: 720 }).arrayBuffer(),
  );

  return sharp(basePng)
    .composite([{ input: Buffer.from(data.qrPng), left: 858, top: 336 }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}
