import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { pdfSafe } from "@/modules/certificates/pdf";

export interface ETicketData {
  name: string;
  reference: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
  qrPng: Uint8Array;
}

export async function generateETicketPdf(data: ETicketData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Influencia e-ticket ${data.reference}`);
  pdf.setProducer("Influencia");
  pdf.setCreator("Influencia");
  const page = pdf.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const titleFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const bodyFont = await pdf.embedFont(StandardFonts.Helvetica);
  const crimson = rgb(0.702, 0.055, 0.098);
  const charcoal = rgb(0.11, 0.09, 0.09);
  const centered = (text: string, y: number, size: number, font = bodyFont, color = charcoal) => {
    const safeText = pdfSafe(font, text).text;
    page.drawText(safeText, { x: (width - font.widthOfTextAtSize(safeText, size)) / 2, y, size, font, color });
  };

  page.drawRectangle({ x: 0, y: height - 145, width, height: 145, color: crimson });
  centered("INFLUENCIA", height - 72, 17, titleFont, rgb(1, 1, 1));
  centered("EVENT E-TICKET", height - 105, 12, titleFont, rgb(1, 1, 1));
  centered(pdfSafe(titleFont, data.eventTitle).text, height - 195, 22, titleFont, crimson);
  centered(pdfSafe(titleFont, data.name).text, height - 260, 24, titleFont);

  const label = (name: string, value: string, y: number) => {
    const k = pdfSafe(titleFont, name).text, v = pdfSafe(bodyFont, value || "To be announced").text;
    page.drawText(k, { x: 88, y, size: 10, font: titleFont, color: crimson });
    page.drawText(v, { x: 88, y: y - 20, size: 13, font: bodyFont, color: charcoal, maxWidth: width - 176 });
  };
  label("REGISTRATION REFERENCE", data.reference, height - 320);
  label("DATE AND TIME", data.eventDate, height - 390);
  label("VENUE", data.venue, height - 460);

  const qr = await pdf.embedPng(data.qrPng);
  page.drawImage(qr, { x: (width - 170) / 2, y: 120, width: 170, height: 170 });
  centered("Show this personal QR at the registration desk", 98, 10);
  centered("Thank you for registering. We look forward to seeing you.", 62, 10);
  return pdf.save();
}
