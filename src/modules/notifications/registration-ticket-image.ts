import { readFile } from "node:fs/promises";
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

const escapeXml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
}[char]!));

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

function linesMarkup(lines: string[], x: number, firstY: number, lineHeight: number, fontSize: number) {
  return lines.map((line, index) =>
    `<text x="${x}" y="${firstY + index * lineHeight}" font-family="Arial, sans-serif" font-size="${fontSize}" fill="#ffffff">${escapeXml(line)}</text>`,
  ).join("");
}

export async function generateRegistrationTicketImage(data: RegistrationTicketImageData): Promise<Buffer> {
  const font = await readFile(new URL("./assets/Geist-Regular.ttf", import.meta.url));
  const embeddedFont = font.toString("base64");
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
  const svg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
      <defs>
        <style>
          @font-face {
            font-family: "Geist Ticket";
            src: url("data:font/ttf;base64,${embeddedFont}") format("truetype");
            font-weight: 100 900;
          }
        </style>
        <linearGradient id="background" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#21171a"/>
          <stop offset="1" stop-color="#09090b"/>
        </linearGradient>
        <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#a90f2d"/>
          <stop offset="1" stop-color="#df2444"/>
        </linearGradient>
      </defs>
      <rect width="1280" height="720" fill="url(#background)"/>
      <rect width="16" height="720" fill="url(#accent)"/>
      <circle cx="640" cy="720" r="520" fill="#6b1024" opacity=".16"/>
      <text x="64" y="82" font-family="Geist Ticket" font-size="24" font-weight="700" letter-spacing="7" fill="#ffffff">INFLUENCIA</text>
      <text x="64" y="126" font-family="Geist Ticket" font-size="17" font-weight="700" letter-spacing="3" fill="#ef4660">${heading}</text>
      <text x="64" y="206" font-family="Geist Ticket" font-size="13" font-weight="700" letter-spacing="2.5" fill="#dc9aa5">EVENT</text>
      ${linesMarkup(eventTitle, 64, 250, 42, 34)}
      <text x="64" y="368" font-family="Geist Ticket" font-size="13" font-weight="700" letter-spacing="2.5" fill="#dc9aa5">DATE &amp; TIME</text>
      <text x="64" y="404" font-family="Geist Ticket" font-size="22" fill="#ffffff">${escapeXml(data.eventDate)}</text>
      <text x="64" y="462" font-family="Geist Ticket" font-size="13" font-weight="700" letter-spacing="2.5" fill="#dc9aa5">VENUE</text>
      ${linesMarkup(venue, 64, 498, 29, 20)}
      <rect x="650" y="54" width="570" height="612" rx="22" fill="#171619" stroke="#63202e" stroke-width="2"/>
      <text x="696" y="112" font-family="Geist Ticket" font-size="13" font-weight="700" letter-spacing="3" fill="#dc9aa5">DELEGATE NAME</text>
      ${linesMarkup(name, 696, 162, 36, 29)}
      <text x="696" y="250" font-family="Geist Ticket" font-size="13" font-weight="700" letter-spacing="3" fill="#dc9aa5">REGISTRATION REFERENCE</text>
      <text x="696" y="290" font-family="Geist Ticket" font-size="27" font-weight="700" fill="#ffffff">${escapeXml(data.reference)}</text>
      <rect x="846" y="324" width="232" height="232" rx="12" fill="#ffffff"/>
      <text x="696" y="598" font-family="Geist Ticket" font-size="14" font-weight="700" letter-spacing="1.5" fill="#ef4660">${status}</text>
      <text x="696" y="627" font-family="Geist Ticket" font-size="13" fill="#dedadd">${qrNote}</text>
      <text x="696" y="648" font-family="Geist Ticket" font-size="13" fill="#dedadd">${ticketNote}</text>
      <text x="64" y="652" font-family="Geist Ticket" font-size="13" letter-spacing="1.5" fill="#a8a2a4">KEEP THIS IMAGE AND YOUR REFERENCE FOR YOUR RECORDS</text>
    </svg>
  `);

  return sharp(svg)
    .composite([{ input: Buffer.from(data.qrPng), left: 858, top: 336 }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}
