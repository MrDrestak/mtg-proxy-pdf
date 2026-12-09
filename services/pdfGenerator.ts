
import { jsPDF } from 'jspdf';
import { PaperFormat } from '../constants';
import { PageLayout } from '../types';
import { getSheetLayout, getImageRect, GUIDE_LINE_WIDTH, CROP_LINE_WIDTH } from './sheetLayout';

export const generatePDF = async (
  pages: PageLayout[],
  scaleX: number = 1.0,
  scaleY: number = 1.0,
  paperFormat: PaperFormat = 'a4',
  foilMode: boolean = false,
  includeCardBack: boolean = false,
  fillCardBacking: boolean = true
) => {
  const layout = getSheetLayout(paperFormat, scaleX, scaleY);
  const { paperW, paperH, slots, xs, ys } = layout;

  // Pre-load card back image as data URL if needed
  let cardBackDataUrl: string | null = null;
  if (includeCardBack) {
    try {
      const response = await fetch('/card-back.png');
      const blob = await response.blob();
      cardBackDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      console.error('Failed to load card-back.png:', err);
    }
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [paperW, paperH],
    compress: false
  });

  // Grid guides and red crop marks. Same drawing for front and reverse pages.
  const drawGuides = () => {
    const x0 = xs[0], x3 = xs[3];
    const y0 = ys[0], y3 = ys[3];

    // Gray separation lines between cards
    doc.setLineWidth(GUIDE_LINE_WIDTH);
    doc.setDrawColor(160, 160, 160);
    xs.forEach(x => doc.line(x, y0, x, y3));
    ys.forEach(y => doc.line(x0, y, x3, y));

    // Red crop marks in the margins, from the paper edge to the grid
    doc.setLineWidth(CROP_LINE_WIDTH);
    doc.setDrawColor(220, 38, 38);
    xs.forEach(x => {
      doc.line(x, 0, x, y0);
      doc.line(x, y3, x, paperH);
    });
    ys.forEach(y => {
      doc.line(0, y, x0, y);
      doc.line(x3, y, paperW, y);
    });
  };

  pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) doc.addPage([paperW, paperH], 'portrait');

    // 1. Draw the actual cards
    page.cards.forEach((card, cardIdx) => {
      if (!card) return;
      const slot = slots[cardIdx];

      // Black slot backing only when "Fondo negro en esquinas" is on and not in foil mode;
      // otherwise transparent or white corners would show as black boxes.
      if (!foilMode && fillCardBacking) {
        doc.setFillColor(0, 0, 0);
        doc.rect(slot.x, slot.y, slot.w, slot.h, 'F');
      }

      // PNG in foil mode keeps the alpha channel
      const imageFormat = (foilMode || card.dataUrl.startsWith('data:image/png')) ? 'PNG' : 'JPEG';

      if (card.printZoom) {
        // Zoomed image is masked to its own slot so it can't spill onto neighbors
        const img = getImageRect(slot, true);
        doc.saveGraphicsState();
        doc.rect(slot.x, slot.y, slot.w, slot.h, null).clip().discardPath();
        doc.addImage(card.dataUrl, imageFormat, img.x, img.y, img.w, img.h, undefined, 'FAST');
        doc.restoreGraphicsState();
      } else {
        doc.addImage(card.dataUrl, imageFormat, slot.x, slot.y, slot.w, slot.h, undefined, 'FAST');
      }
    });

    // 2. Guides and crop marks
    drawGuides();

    // 3. Reverso page if includeCardBack is enabled and the image loaded
    if (includeCardBack && cardBackDataUrl) {
      doc.addPage([paperW, paperH], 'portrait');

      page.cards.forEach((card, cardIdx) => {
        if (!card) return;
        const slot = slots[cardIdx];
        try {
          doc.addImage(cardBackDataUrl, 'PNG', slot.x, slot.y, slot.w, slot.h, undefined, 'FAST');
        } catch (err) {
          console.error('Error adding reverso image:', err);
          // Gray placeholder if the image fails to add
          doc.setFillColor(100, 100, 100);
          doc.rect(slot.x, slot.y, slot.w, slot.h, 'F');
        }
      });

      drawGuides();
    }
  });

  const filename = paperFormat === 'a4'
    ? 'mtg-proxies-a4-layout.pdf'
    : paperFormat === 'letter'
    ? 'mtg-proxies-carta-layout.pdf'
    : 'mtg-proxies-oficio-layout.pdf';
  doc.save(filename);
};
