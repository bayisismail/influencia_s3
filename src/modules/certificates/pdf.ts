import { PDFDocument, rgb, StandardFonts, type PDFImage, type PDFFont } from "pdf-lib";
import QRCode from "qrcode";

export interface CertificateDesign {
  backgroundColor?: string; primaryColor?: string; accentColor?: string; textColor?: string;
  fontStyle?: "classic" | "modern"; layout?: "classic" | "modern"; fontScale?: number;
}

export interface CertificateData {
  name: string; eventTitle: string; eventDate: string; venue?: string; organizer: string;
  signatoryName?: string; signatoryTitle?: string; signaturePng?: Uint8Array | null;
  logoPng?: Uint8Array | null; backgroundPng?: Uint8Array | null; design?: CertificateDesign;
  code: string; verifyUrl: string; heading?: string; bodyText?: string;
}

const DEFAULT_DESIGN = {
  backgroundColor: "#f7f3f0", primaryColor: "#b30e19", accentColor: "#d6ad50", textColor: "#1c1717",
  fontStyle: "classic" as const, layout: "classic" as const, fontScale: 100,
};

function color(value: string | undefined, fallback: string) {
  const hex = value && /^#[0-9a-fA-F]{6}$/.test(value) ? value.slice(1) : fallback.slice(1);
  return rgb(
    parseInt(hex.slice(0, 2), 16) / 255,
    parseInt(hex.slice(2, 4), 16) / 255,
    parseInt(hex.slice(4, 6), 16) / 255,
  );
}

function drawImageContain(page: ReturnType<PDFDocument["addPage"]>, image: PDFImage, x: number, y: number, maxWidth: number, maxHeight: number) {
  const scaled = image.scale(Math.min(maxWidth / image.width, maxHeight / image.height));
  page.drawImage(image, { x: x + (maxWidth - scaled.width) / 2, y: y + (maxHeight - scaled.height) / 2, width: scaled.width, height: scaled.height });
}

/** The built-in PDF fonts only cover Latin-1; anything else is replaced so generation never fails (admin is warned in the UI). */
export function pdfSafe(font: PDFFont, text: string): { text: string; lossy: boolean } {
  const set = new Set(font.getCharacterSet());
  let lossy = false;
  const out = [...text.normalize("NFC")].map((ch) => {
    if (set.has(ch.codePointAt(0)!)) return ch;
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (base && [...base].every((c) => set.has(c.codePointAt(0)!))) return base;
    lossy = true; return "?";
  }).join("");
  return { text: out.replace(/[\r\n\t]+/g, " "), lossy };
}
export const canRenderName = (name: string) => !name.normalize("NFC").split("").some((c) => c.charCodeAt(0) > 0x17f && !/[̀-ͯ]/.test(c));

function fit(font: PDFFont, text: string, size: number, max: number) { let s = size; while (s > 10 && font.widthOfTextAtSize(text, s) > max) s -= 1; return s; }

/** One A4-landscape page per certificate, in a single PDF. */
export async function generateCertificatesPdf(items: CertificateData[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(items.length === 1 ? `Certificate ${items[0].code}` : "Certificates"); pdf.setProducer("Influencia"); pdf.setCreator("Influencia");
  const serifB = await pdf.embedFont(StandardFonts.TimesRomanBold), serif = await pdf.embedFont(StandardFonts.TimesRoman), sans = await pdf.embedFont(StandardFonts.Helvetica), sansB = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const c of items) {
    const W = 841.89, H = 595.28; const page = pdf.addPage([W, H]); const mid = W / 2;
    const design = { ...DEFAULT_DESIGN, ...c.design };
    const primary = color(design.primaryColor, DEFAULT_DESIGN.primaryColor);
    const accent = color(design.accentColor, DEFAULT_DESIGN.accentColor);
    const background = color(design.backgroundColor, DEFAULT_DESIGN.backgroundColor);
    const textColor = color(design.textColor, DEFAULT_DESIGN.textColor);
    const scale = Number.isFinite(design.fontScale) ? Math.min(120, Math.max(80, design.fontScale)) / 100 : 1;
    const headingFont = design.fontStyle === "modern" ? sansB : serifB;
    const bodyFont = design.fontStyle === "modern" ? sans : serif;
    const scaled = (size: number) => size * scale;
    const center = (t: string, y: number, font: PDFFont, size: number, colorValue = textColor, max = W - 160) => {
      const target = scaled(size);
      const s = fit(font, t, target, max); page.drawText(t, { x: mid - font.widthOfTextAtSize(t, s) / 2, y, size: s, font, color: colorValue });
    };
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: background });
    if (c.backgroundPng) {
      try {
        const image = await pdf.embedPng(c.backgroundPng);
        page.drawImage(image, { x: 0, y: 0, width: W, height: H, opacity: 0.14 });
      } catch { /* ignore an invalid optional background */ }
    }
    if (design.layout === "modern") {
      page.drawRectangle({ x: 0, y: 0, width: 14, height: H, color: primary });
      page.drawRectangle({ x: 14, y: H - 14, width: W - 14, height: 14, color: primary });
      page.drawLine({ start: { x: 70, y: 40 }, end: { x: W - 70, y: 40 }, thickness: 1.2, color: accent });
    } else {
      page.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: primary, borderWidth: 6 });
      page.drawRectangle({ x: 34, y: 34, width: W - 68, height: H - 68, borderColor: accent, borderWidth: 1.2 });
      page.drawRectangle({ x: 0, y: H - 14, width: W, height: 14, color: primary });
    }
    center("INFLUENCIA", H - 88, sansB, 20, primary);
    if (c.logoPng) {
      try {
        const image = await pdf.embedPng(c.logoPng);
        drawImageContain(page, image, 56, H - 112, 58, 58);
      } catch { /* ignore an invalid optional logo */ }
    }
    center(pdfSafe(headingFont, c.heading || "Certificate of Participation").text, H - 150, headingFont, 40, primary);
    center("This is to certify that", H - 196, bodyFont, 16, textColor);
    center(pdfSafe(headingFont, c.name).text, H - 250, headingFont, 38, primary, W - 200);
    page.drawLine({ start: { x: mid - 200, y: H - 262 }, end: { x: mid + 200, y: H - 262 }, thickness: 1, color: accent });
    const body = pdfSafe(bodyFont, c.bodyText || "has participated in").text;
    center(body, H - 296, bodyFont, 16, textColor);
    center(pdfSafe(headingFont, c.eventTitle).text, H - 334, headingFont, 26, primary);
    center(pdfSafe(bodyFont, [c.eventDate, c.venue].filter(Boolean).join("  ·  ")).text, H - 364, bodyFont, 15, textColor);
    // signature block
    const sy = 120;
    if (c.signaturePng) { try { const img = await pdf.embedPng(c.signaturePng); const d = img.scale(Math.min(150 / img.width, 55 / img.height)); page.drawImage(img, { x: 190 - d.width / 2, y: sy + 6, width: d.width, height: d.height }); } catch { /* ignore a bad signature image */ } }
    page.drawLine({ start: { x: 90, y: sy }, end: { x: 290, y: sy }, thickness: 0.8, color: textColor });
    const sig1 = pdfSafe(sansB, c.signatoryName || "Authorized Signatory").text, sig2 = pdfSafe(sans, c.signatoryTitle || c.organizer).text;
    const sig1Size = scaled(11), sig2Size = scaled(9.5);
    page.drawText(sig1, { x: 190 - sansB.widthOfTextAtSize(sig1, sig1Size) / 2, y: sy - 15, size: sig1Size, font: sansB, color: textColor });
    page.drawText(sig2, { x: 190 - sans.widthOfTextAtSize(sig2, sig2Size) / 2, y: sy - 28, size: sig2Size, font: sans, color: textColor });
    const org = pdfSafe(sans, `Organized by ${c.organizer}`).text, orgSize = scaled(10);
    page.drawText(org, { x: mid - sans.widthOfTextAtSize(org, orgSize) / 2, y: 62, size: orgSize, font: sans, color: textColor });
    // verification QR + id
    const qr = await pdf.embedPng(Buffer.from((await QRCode.toDataURL(c.verifyUrl, { margin: 1, width: 240, errorCorrectionLevel: "M" })).split(",")[1], "base64"));
    page.drawImage(qr, { x: W - 190, y: 78, width: 90, height: 90 });
    const verifySize = scaled(8), codeSize = scaled(7.5);
    page.drawText("Scan to verify", { x: W - 190 + 45 - sans.widthOfTextAtSize("Scan to verify", verifySize) / 2, y: 66, size: verifySize, font: sans, color: textColor });
    page.drawText(c.code, { x: W - 190 + 45 - sansB.widthOfTextAtSize(c.code, codeSize) / 2, y: 54, size: codeSize, font: sansB, color: primary });
  }
  return pdf.save();
}
