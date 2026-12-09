import { PAPER_SIZES, CARD, GRID, PRINT_ZOOM, getMargins, PaperFormat } from '../constants';

/**
 * Single source of truth for sheet geometry (all values in mm).
 * The PDF generator and the sheet preview both read from here, so the preview
 * is the same layout the PDF prints.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SheetLayout {
  paperW: number;
  paperH: number;
  slots: Rect[];   // 9 card slots, row by row
  xs: number[];    // 4 vertical grid lines (x of each card boundary)
  ys: number[];    // 4 horizontal grid lines (y of each card boundary)
}

export const getSheetLayout = (
  paperFormat: PaperFormat = 'a4',
  scaleX: number = 1,
  scaleY: number = 1
): SheetLayout => {
  const paper = PAPER_SIZES[paperFormat];
  const margin = getMargins(paperFormat);

  const slots: Rect[] = [];
  for (let i = 0; i < GRID.cols * GRID.rows; i++) {
    const col = i % GRID.cols;
    const row = Math.floor(i / GRID.cols);
    slots.push({
      x: (margin.left + col * (CARD.width + GRID.spacing)) * scaleX,
      y: (margin.top + row * (CARD.height + GRID.spacing)) * scaleY,
      w: CARD.width * scaleX,
      h: CARD.height * scaleY,
    });
  }

  const xs = [0, 1, 2, 3].map(k => (margin.left + k * CARD.width) * scaleX);
  const ys = [0, 1, 2, 3].map(k => (margin.top + k * CARD.height) * scaleY);

  return { paperW: paper.width, paperH: paper.height, slots, xs, ys };
};

/**
 * Where the image is drawn inside its slot. A zoomed card is enlarged from the
 * slot center; the caller clips it to the slot.
 */
export const getImageRect = (slot: Rect, zoomed: boolean): Rect => {
  const w = zoomed ? slot.w * PRINT_ZOOM.x : slot.w;
  const h = zoomed ? slot.h * PRINT_ZOOM.y : slot.h;
  return {
    x: slot.x - (w - slot.w) / 2,
    y: slot.y - (h - slot.h) / 2,
    w,
    h,
  };
};

// Line widths used on the printed sheet (mm)
export const GUIDE_LINE_WIDTH = 0.08; // gray separation lines between cards
export const CROP_LINE_WIDTH = 0.3;   // red crop marks
