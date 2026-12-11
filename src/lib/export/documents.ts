import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import PDFDocument from "pdfkit";

function splitLines(text: string): string[] {
  return text.replace(/\r\n/g, "\n").split("\n");
}

export async function buildPdfBuffer(input: {
  title: string;
  subtitle?: string;
  body: string;
  footerNote?: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 56,
      info: {
        Title: input.title,
        Author: "LINGVYA",
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(18).text(input.title, { align: "left" });
    if (input.subtitle) {
      doc.moveDown(0.4);
      doc.fontSize(10).fillColor("#444444").text(input.subtitle);
      doc.fillColor("#000000");
    }
    doc.moveDown();
    doc.fontSize(11);
    for (const line of splitLines(input.body)) {
      doc.text(line.length ? line : " ", { paragraphGap: 2 });
    }
    if (input.footerNote) {
      doc.moveDown();
      doc.fontSize(9).fillColor("#555555").text(input.footerNote);
    }
    doc.end();
  });
}

export async function buildDocxBuffer(input: {
  title: string;
  subtitle?: string;
  body: string;
  footerNote?: string;
}): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({
      text: input.title,
      heading: HeadingLevel.HEADING_1,
    }),
  ];

  if (input.subtitle) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: input.subtitle, italics: true, size: 20 })],
      }),
    );
  }

  children.push(new Paragraph({ text: "" }));

  for (const line of splitLines(input.body)) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: line || " ", size: 22 })],
      }),
    );
  }

  if (input.footerNote) {
    children.push(new Paragraph({ text: "" }));
    children.push(
      new Paragraph({
        children: [new TextRun({ text: input.footerNote, italics: true, size: 18 })],
      }),
    );
  }

  const document = new Document({
    sections: [{ children }],
  });

  return Packer.toBuffer(document);
}
