import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export async function watermarkEbookPdf(bytes: Uint8Array, email: string) {
  const pdf = await PDFDocument.load(bytes);
  const pages = pdf.getPages();
  if (!pages.length) throw new Error('The ebook PDF has no pages');

  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const textWidth = font.widthOfTextAtSize(email, 1);
  const angle = 45;
  const rotation = degrees(angle);
  const cos = Math.SQRT1_2;
  const sin = Math.SQRT1_2;

  for (const page of pages) {
    const { x, y, width, height } = page.getCropBox();
    const shortSide = Math.min(width, height);
    const size = Math.min(
      16,
      shortSide * 0.027,
      (shortSide * 0.52) / textWidth
    );
    const labelWidth = textWidth * size;
    const columnSpacing = labelWidth + size * 4;
    const rowSpacing = size * 7;

    // Project the page bounds onto the tilted grid so the pattern reaches every edge.
    const halfExtent = (width * cos + height * sin) / 2;
    const edgeRow = Math.ceil(halfExtent / rowSpacing);
    const edgeColumn = Math.ceil((halfExtent + labelWidth / 2) / columnSpacing);
    const style = { font, size, rotate: rotation };

    for (let row = -edgeRow; row <= edgeRow; row++) {
      for (let column = -edgeColumn; column <= edgeColumn; column++) {
        const along = column * columnSpacing - labelWidth / 2;
        const across = row * rowSpacing;
        const textX = x + width / 2 + along * cos - across * sin;
        const textY = y + height / 2 + along * sin + across * cos;

        page.drawText(email, {
          ...style,
          x: textX + 0.6,
          y: textY - 0.6,
          color: rgb(1, 1, 1),
          opacity: 0.45
        });
        page.drawText(email, {
          ...style,
          x: textX,
          y: textY,
          color: rgb(0.2, 0.2, 0.2),
          opacity: 0.38
        });
      }
    }
  }

  return pdf.save();
}
