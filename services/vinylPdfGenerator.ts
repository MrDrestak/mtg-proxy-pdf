import { CardImage, PageLayout } from '../types';
import { processCardImageWithBlackCorners } from './imageProcessor';
import { processVinylCard } from './vinylProcessor';

/**
 * Modo Vinyl: image preparation only. The PDF layout stays the standard one.
 * Each card is rebuilt from its original image with the Holográfico processing
 * (deep black crush + contrast boost), then near-white pixels are made transparent
 * so the foil card underneath shows through.
 * Returns new pages; the caller passes them to the standard generatePDF.
 */
export const prepareVinylPages = async (
  pages: PageLayout[],
  deepBlackLevel: number = 45,
  fixCorners: boolean = true
): Promise<PageLayout[]> => {
  const cache = new Map<string, string>();

  const processed = async (card: CardImage): Promise<string> => {
    const source = card.originalDataUrl || card.dataUrl;
    if (!cache.has(source)) {
      const holo = await processCardImageWithBlackCorners(source, {
        fixWhiteCorners: fixCorners,
        foilMode: true,
        deepBlackThreshold: deepBlackLevel,
        boostContrast: true
      });
      cache.set(source, await processVinylCard(holo));
    }
    return cache.get(source)!;
  };

  const result: PageLayout[] = [];
  for (const page of pages) {
    const cards: (CardImage | null)[] = [];
    for (const card of page.cards) {
      if (!card) {
        cards.push(null);
        continue;
      }
      cards.push({ ...card, dataUrl: await processed(card) });
    }
    result.push({ ...page, cards });
  }
  return result;
};
