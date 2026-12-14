import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Edit2, FileText } from 'lucide-react';
import { PageLayout, CardImage } from '../types';
import { PaperFormat } from '../constants';
import { getSheetLayout, getImageRect, GUIDE_LINE_WIDTH, CROP_LINE_WIDTH } from '../services/sheetLayout';

/**
 * Preview of the printed PDF. Uses the same geometry as the PDF generator (sheetLayout),
 * so positions, zoom, guides, crop marks and reverse pages match the file.
 */
interface SheetPreviewModalProps {
  pages: PageLayout[];          // Already prepared exactly as the PDF will use them
  isLoading?: boolean;
  paperFormat: PaperFormat;
  scaleX: number;
  scaleY: number;
  foilMode: boolean;            // Effective foil mode (no black backing when true)
  fillCardBacking: boolean;     // "Fondo negro en esquinas"
  includeCardBack: boolean;
  onEditOrder: () => void;
  onExportPDF?: () => void;
  onClose: () => void;
  isVisible: boolean;
}

const CARD_BACK_URL = '/card-back.png';

// Position in mm as a percentage of the paper box
const pct = (mm: number, total: number) => `${(mm / total) * 100}%`;
// Line thickness in mm, kept at least 1px so it stays visible on screen
const thick = (mm: number, total: number) => `max(1px, ${(mm / total) * 100}%)`;

interface Side {
  page: PageLayout;
  side: 'front' | 'back';
}

const SheetPreviewModal: React.FC<SheetPreviewModalProps> = ({
  pages,
  isLoading = false,
  paperFormat,
  scaleX,
  scaleY,
  foilMode,
  fillCardBacking,
  includeCardBack,
  onEditOrder,
  onExportPDF,
  onClose,
  isVisible
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);

  if (!isVisible) return null;

  // Each PDF page: front, plus a reverse page after it when includeCardBack is on
  const sides: Side[] = pages.flatMap((page): Side[] =>
    includeCardBack
      ? [{ page, side: 'front' }, { page, side: 'back' }]
      : [{ page, side: 'front' }]
  );
  const totalCards = pages.reduce((n, p) => n + p.cards.filter(Boolean).length, 0);
  const idx = Math.min(currentIndex, Math.max(0, sides.length - 1));
  const current = sides[idx];

  const layout = getSheetLayout(paperFormat, scaleX, scaleY);
  const { paperW, paperH, slots, xs, ys } = layout;
  const backing = !foilMode && fillCardBacking;

  const renderCards = () => {
    if (!current) return null;
    return current.page.cards.map((card: CardImage | null, i) => {
      if (!card) return null;
      const slot = slots[i];
      const box = {
        left: pct(slot.x, paperW),
        top: pct(slot.y, paperH),
        width: pct(slot.w, paperW),
        height: pct(slot.h, paperH)
      };

      if (current.side === 'back') {
        return (
          <img
            key={`back-${i}`}
            src={CARD_BACK_URL}
            alt=""
            style={{ position: 'absolute', ...box, objectFit: 'fill', maxWidth: 'none' }}
          />
        );
      }

      // Front: slot clips the image (zoom stays inside the slot, like the PDF clip)
      const img = getImageRect(slot, !!card.printZoom);
      return (
        <div
          key={`front-${card.id}-${i}`}
          title={card.name}
          style={{
            position: 'absolute',
            ...box,
            overflow: 'hidden',
            backgroundColor: backing ? '#000' : undefined
          }}
        >
          <img
            src={card.dataUrl}
            alt={card.name}
            style={{
              position: 'absolute',
              left: pct(img.x - slot.x, slot.w),
              top: pct(img.y - slot.y, slot.h),
              width: pct(img.w, slot.w),
              height: pct(img.h, slot.h),
              maxWidth: 'none', // Tailwind's img reset would clamp the zoomed width and shift it off-center
              objectFit: 'fill'
            }}
          />
        </div>
      );
    });
  };

  const renderGuides = () => {
    const top0 = ys[0];
    const top3 = ys[3];
    const left0 = xs[0];
    const right3 = xs[3];
    const gray = '#a0a0a0';
    const red = '#dc2626';

    return (
      <>
        {/* Gray separation lines between cards */}
        {xs.map((x, i) => (
          <div
            key={`gv-${i}`}
            style={{
              position: 'absolute',
              left: pct(x - GUIDE_LINE_WIDTH / 2, paperW),
              width: thick(GUIDE_LINE_WIDTH, paperW),
              top: pct(top0, paperH),
              height: pct(top3 - top0, paperH),
              backgroundColor: gray
            }}
          />
        ))}
        {ys.map((y, i) => (
          <div
            key={`gh-${i}`}
            style={{
              position: 'absolute',
              top: pct(y - GUIDE_LINE_WIDTH / 2, paperH),
              height: thick(GUIDE_LINE_WIDTH, paperH),
              left: pct(left0, paperW),
              width: pct(right3 - left0, paperW),
              backgroundColor: gray
            }}
          />
        ))}
        {/* Red crop marks in the margins */}
        {xs.flatMap((x, i) => [
          <div
            key={`cv-top-${i}`}
            style={{
              position: 'absolute',
              left: pct(x - CROP_LINE_WIDTH / 2, paperW),
              width: thick(CROP_LINE_WIDTH, paperW),
              top: '0%',
              height: pct(top0, paperH),
              backgroundColor: red
            }}
          />,
          <div
            key={`cv-bot-${i}`}
            style={{
              position: 'absolute',
              left: pct(x - CROP_LINE_WIDTH / 2, paperW),
              width: thick(CROP_LINE_WIDTH, paperW),
              top: pct(top3, paperH),
              height: pct(paperH - top3, paperH),
              backgroundColor: red
            }}
          />
        ])}
        {ys.flatMap((y, i) => [
          <div
            key={`ch-left-${i}`}
            style={{
              position: 'absolute',
              top: pct(y - CROP_LINE_WIDTH / 2, paperH),
              height: thick(CROP_LINE_WIDTH, paperH),
              left: '0%',
              width: pct(left0, paperW),
              backgroundColor: red
            }}
          />,
          <div
            key={`ch-right-${i}`}
            style={{
              position: 'absolute',
              top: pct(y - CROP_LINE_WIDTH / 2, paperH),
              height: thick(CROP_LINE_WIDTH, paperH),
              left: pct(right3, paperW),
              width: pct(paperW - right3, paperW),
              backgroundColor: red
            }}
          />
        ])}
      </>
    );
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="border-b p-6 flex justify-between items-center bg-gradient-to-r from-blue-50 to-indigo-50">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Vista Previa de Hojas</h2>
            <p className="text-sm text-gray-600 mt-1">
              {totalCards} cartas en {pages.length} {pages.length === 1 ? 'hoja' : 'hojas'}
              {includeCardBack && (
                <span className="ml-2 text-blue-600 font-semibold">
                  → {sides.length} páginas PDF (frente + reverso)
                </span>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-200 hover:bg-gray-300 rounded-lg font-semibold transition-colors"
          >
            Cerrar
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8">
          <div className="mb-8 flex justify-center">
            {isLoading || !current ? (
              <div className="w-full max-w-md py-24 text-center text-gray-500">
                {isLoading ? 'Preparando vista previa…' : 'No hay cartas para imprimir'}
              </div>
            ) : (
              <div
                className="relative bg-white shadow border border-gray-300 w-full"
                style={{ maxWidth: 460, aspectRatio: `${paperW} / ${paperH}` }}
              >
                {renderCards()}
                {renderGuides()}
              </div>
            )}
          </div>

          {/* Navigation and Controls */}
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-center gap-6">
              <button
                onClick={() => setCurrentIndex(Math.max(0, idx - 1))}
                disabled={idx === 0}
                className="p-2 rounded-lg bg-gray-200 text-gray-700 hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft size={24} />
              </button>

              <div className="text-center min-w-48">
                {current && (
                  <>
                    <p className="text-lg font-semibold text-gray-900">
                      Página {idx + 1} de {sides.length}
                    </p>
                    <p className="text-xs text-gray-500">
                      {current.side === 'front' ? 'Frente' : 'Reverso'} · Hoja {pages.indexOf(current.page) + 1} de {pages.length}
                    </p>
                  </>
                )}
              </div>

              <button
                onClick={() => setCurrentIndex(Math.min(sides.length - 1, idx + 1))}
                disabled={idx >= sides.length - 1}
                className="p-2 rounded-lg bg-gray-200 text-gray-700 hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight size={24} />
              </button>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 justify-center">
              <button
                onClick={onEditOrder}
                className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition-colors"
              >
                <Edit2 size={18} />
                Editar Orden
              </button>
              {onExportPDF && (
                <button
                  onClick={onExportPDF}
                  className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors"
                >
                  <FileText size={18} />
                  Exportar PDF
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SheetPreviewModal;
