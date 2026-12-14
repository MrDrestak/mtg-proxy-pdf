import React, { useEffect, useMemo, useState } from 'react';
import { ConflictCandidate } from '../types';
import { readFileDataUrl } from '../services/folderSearch';

/**
 * Lets the user pick which version of a card to use when the folder holds
 * several versions with different nicknames.
 */
interface ConflictResolverModalProps {
  isVisible: boolean;
  conflicts: { [cardLine: string]: ConflictCandidate[] };
  onConfirm: (choices: { [cardLine: string]: ConflictCandidate }) => void;
  onSkip: () => void;
}

const ConflictResolverModal: React.FC<ConflictResolverModalProps> = ({
  isVisible,
  conflicts,
  onConfirm,
  onSkip
}) => {
  const [choices, setChoices] = useState<{ [cardLine: string]: string }>({});
  const [thumbs, setThumbs] = useState<{ [key: string]: string }>({});

  const lines = useMemo(() => Object.keys(conflicts), [conflicts]);

  // Reset choices when a new set of conflicts arrives
  useEffect(() => {
    setChoices({});
  }, [conflicts]);

  // Load thumbnails for every candidate
  useEffect(() => {
    if (!isVisible) return;
    let cancelled = false;
    const load = async () => {
      for (const line of lines) {
        for (const candidate of conflicts[line]) {
          const key = `${line}|${candidate.path}`;
          try {
            const url = await readFileDataUrl(candidate.dirHandle, candidate.filename);
            if (!cancelled) setThumbs(prev => ({ ...prev, [key]: url }));
          } catch (err) {
            console.error('Could not load preview for', candidate.path, err);
          }
        }
      }
    };
    load();
    return () => { cancelled = true; };
  }, [isVisible, conflicts, lines]);

  if (!isVisible || lines.length === 0) return null;

  const allChosen = lines.every(line => choices[line]);

  const handleConfirm = () => {
    const selected: { [cardLine: string]: ConflictCandidate } = {};
    for (const line of lines) {
      const candidate = conflicts[line].find(c => c.path === choices[line]);
      if (candidate) selected[line] = candidate;
    }
    onConfirm(selected);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-6 border-b bg-amber-50">
          <h2 className="text-2xl font-bold text-gray-900">Elige la versión de cada carta</h2>
          <p className="text-sm text-gray-600 mt-1">
            Hay varias versiones con distinto nickname. Elige cuál usar para cada carta.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {lines.map(line => (
            <div key={line}>
              <p className="font-semibold text-gray-900 mb-2">{line}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {conflicts[line].map(candidate => {
                  const selected = choices[line] === candidate.path;
                  const thumb = thumbs[`${line}|${candidate.path}`];
                  return (
                    <label
                      key={candidate.path}
                      className={`cursor-pointer rounded-lg border-2 p-2 flex flex-col gap-2 transition-colors ${
                        selected ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-400'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`choice-${line}`}
                        className="sr-only"
                        checked={selected}
                        onChange={() => setChoices(prev => ({ ...prev, [line]: candidate.path }))}
                      />
                      <div className="aspect-[63/88] bg-gray-100 rounded overflow-hidden flex items-center justify-center">
                        {thumb ? (
                          <img src={thumb} alt={candidate.filename} className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-xs text-gray-400">Cargando…</span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {candidate.nickname ? `[${candidate.nickname}]` : 'Sin nickname'}
                      </p>
                      <p className="text-xs text-gray-500 font-mono truncate" title={candidate.path}>
                        {candidate.filename}
                      </p>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="p-4 border-t flex justify-end gap-3 bg-gray-50">
          <button
            onClick={onSkip}
            className="px-4 py-2 text-gray-700 bg-gray-200 hover:bg-gray-300 rounded-lg font-semibold transition-colors"
          >
            Omitir estas cartas
          </button>
          <button
            onClick={handleConfirm}
            disabled={!allChosen}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Usar las elegidas ({Object.keys(choices).length}/{lines.length})
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConflictResolverModal;
