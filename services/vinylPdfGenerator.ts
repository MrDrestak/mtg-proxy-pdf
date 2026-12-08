import { jsPDF } from 'jspdf';
import { PAPER_SIZES, CARD, GRID, VINYL_GAP, VINYL_CUT_LINE_WIDTH, PaperFormat } from '../constants';
import { PageLayout, CardImage } from '../types';
import { processVinylCard } from './vinylProcessor';

/**
 * Vinyl PDF: cards separated by VINYL_GAP mm, red cut lines in the centre of each gap
 * (they never touch the art), no black backing, no corner fill, no reverse pages.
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

    // 2. Cut lines in the centre of every gap, running the full sheet
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(VINYL_CUT_LINE_WIDTH);
    for (let k = 0; k <= GRID.cols; k++) {
      const x = (left + k * pitchX - VINYL_GAP / 2) * scaleX;
      doc.line(x, 0, x, paper.height);
    }
    for (let k = 0; k <= GRID.rows; k++) {
      const y = (top + k * pitchY - VINYL_GAP / 2) * scaleY;
      doc.line(0, y, paper.width, y);
    }
  }

  const filename = paperFormat === 'a4'
    ? 'mtg-vinyl-a4.pdf'
    : paperFormat === 'letter'
    ? 'mtg-vinyl-carta.pdf'
    : 'mtg-vinyl-oficio.pdf';
  doc.save(filename);
};
