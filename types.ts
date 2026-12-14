
export type CardColor = 'W' | 'U' | 'B' | 'R' | 'G' | 'M' | 'C'; // White, Blue, Black, Red, Green, Multicolor, Colorless

export interface CardImage {
  id: string;
  name: string;
  nickname?: string;
  dataUrl: string;
  originalDataUrl?: string;
  type?: string;
  createdAt?: Date;
  colors?: CardColor[];
  tags?: string[];
  notes?: string;
  isFoil?: boolean;
  sourcePath?: string;  // Para Modo 2 (búsqueda en carpeta)
  printZoom?: boolean;  // Print tab only: draw the front image 10% larger, centered
}

// One file that could satisfy a card line when several versions exist (e.g. different nicknames)
export interface ConflictCandidate {
  filename: string;
  path: string;
  nickname: string;     // '' when the file has no [nickname]
  dirHandle: any;       // FileSystemDirectoryHandle
}

export interface SearchResult {
  processed: number;                    // Total nombres en textarea
  found: CardImage[];                   // ✓ Encontradas
  notFound: string[];                   // ✗ No encontradas
  conflicts: {
    [cardName: string]: string[]        // ⚠️ 2+ rutas sin resolver (solo aviso si no se elige)
  };
  // Versions the user must choose between, keyed by the card line
  conflictCandidates?: {
    [cardName: string]: ConflictCandidate[]
  };
}

export interface PageLayout {
  pageNumber: number;
  cards: (CardImage | null)[]; // Max 9 cards
}

export const MTG_COLORS: Record<CardColor, { label: string; color: string }> = {
  'W': { label: 'Blanco', color: '#F0E6D2' },
  'U': { label: 'Azul', color: '#0E68AB' },
  'B': { label: 'Negro', color: '#150B00' },
  'R': { label: 'Rojo', color: '#D3291C' },
  'G': { label: 'Verde', color: '#00733E' },
  'M': { label: 'Multi', color: '#9D7C3E' },
  'C': { label: 'Incoloro', color: '#C0C0C0' }
};
