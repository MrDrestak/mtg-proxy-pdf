import { jsPDF } from 'jspdf';
import { PAPER_SIZES, CARD, GRID, VINYL_GAP, VINYL_CUT_LINE_WIDTH, PaperFormat } from '../constants';
import { PageLayout, CardImage } from '../types';
import { processVinylCard } from './vinylProcessor';

/**
 * Vinyl PDF: cards separated by VINYL_GAP mm, with a red cut outline around each card slot
 * (the line sits just outside the card border, never on the art), no black backing, no corner fill, no reverse pages.
 * Each card is rebuilt from its original image so earlier black-corner processing is not used.
 */
export const generateVinylPDF = async (
  pages: PageLayout[],
  paperFormat: PaperFormat = 'a4',
  scaleX: number = 1.0,
  scaleY: number = 1.0
) => {
  const paper = PAPER_SIZES[paperFormat];
  const pitchX = CARD.width + VINYL_GAP;
  const pitchY = CARD.height + VINYL_GAP;
  const gridW = GRID.cols * CARD.width + (GRID.cols - 1) * VINYL_GAP;
  const gridH = GRID.rows * CARD.height + (GRID.rows - 1) * VINYL_GAP;
  const left = (paper.width - gridW) / 2;
  const top = (paper.height - gridH) / 2;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [paper.width, paper.height],
    compress: false
  });

  // Cache processed images so a card used on several pages is processed once
  const cache = new Map<string, string>();
  const processed = async (card: CardImage): Promise<string> => {
    const source = card.originalDataUrl || card.dataUrl;
    if (!cache.has(source)) {
      cache.set(source, await processVinylCard(source));
    }
    return cache.get(source)!;
  };

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
    if (pageIdx > 0) doc.addPage([paper.width, paper.height], 'portrait');
    const page = pages[pageIdx];

    // 1. Cards (transparent where the image is white)
    for (let cardIdx = 0; cardIdx < page.cards.length; cardIdx++) {
      const card = page.cards[cardIdx];
      if (!card) continue;
      const col = cardIdx % GRID.cols;
      const row = Math.floor(cardIdx / GRID.cols);
      const x = (left + col * pitchX) * scaleX;
      const y = (top + row * pitchY) * scaleY;
      const url = await processed(card);
      doc.addImage(url, 'PNG', x, y, CARD.width * scaleX, CARD.height * scaleY, undefined, 'FAST');
    }

    // 2. Cut outline around every card slot. The line's inner edge sits right on the
    // card border, so it never overlaps the art. Drawn for all 9 slots so the template shows.
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(VINYL_CUT_LINE_WIDTH);
    const half = VINYL_CUT_LINE_WIDTH / 2;
    for (let cardIdx = 0; cardIdx < GRID.cols * GRID.rows; cardIdx++) {
      const col = cardIdx % GRID.cols;
      const row = Math.floor(cardIdx / GRID.cols);
      const x = (left + col * pitchX) * scaleX - half;
      const y = (top + row * pitchY) * scaleY - half;
      const w = CARD.width * scaleX + VINYL_CUT_LINE_WIDTH;
      const h = CARD.height * scaleY + VINYL_CUT_LINE_WIDTH;
      doc.rect(x, y, w, h, 'S');
    }
  }

  const filename = paperFormat === 'a4'
    ? 'mtg-vinyl-a4.pdf'
    : paperFormat === 'letter'
    ? 'mtg-vinyl-carta.pdf'
    : 'mtg-vinyl-oficio.pdf';
  doc.save(filename);
};
