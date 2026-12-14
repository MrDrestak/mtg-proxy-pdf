import { CardImage, SearchResult, ConflictCandidate } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { processCardImageWithBlackCorners } from './imageProcessor';

/**
 * File types supported for card images
 */
const SUPPORTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

/**
 * Splits "Name [Nickname]" into its base name and nickname.
 * Used for list lines and for file names alike.
 */
export function parseCardName(text: string): { base: string; nickname: string } {
  const trimmed = text.trim();
  const match = trimmed.match(/^(.*?)\s*\[([^\]]*)\]\s*$/);
  if (match) {
    return { base: match[1].trim(), nickname: match[2].trim() };
  }
  return { base: trimmed, nickname: '' };
}

/**
 * Filename without its extension
 */
function getFilenameStem(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '');
}

/**
 * Checks if a file has a supported image extension
 */
function isSupportedImageFile(filename: string): boolean {
  const ext = filename.toLowerCase().substring(filename.lastIndexOf('.'));
  return SUPPORTED_EXTENSIONS.includes(ext);
}

interface FileEntry {
  filename: string;
  path: string;
  dirHandle: any;
  base: string;      // name without extension or [nickname]
  nickname: string;
}

/**
 * Reads a file from the folder as a data URL
 */
export async function readFileDataUrl(dirHandle: any, filename: string): Promise<string> {
  const fileHandle = await dirHandle.getFileHandle(filename);
  const file = await fileHandle.getFile();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Builds a processed CardImage from a file in the folder
 */
export async function loadCardFromFile(
  dirHandle: any,
  filename: string,
  path: string,
  name: string,
  nickname: string,
  fixCorners: boolean = true
): Promise<CardImage> {
  const dataUrl = await readFileDataUrl(dirHandle, filename);
  const processedDataUrl = await processCardImageWithBlackCorners(dataUrl, {
    fixWhiteCorners: fixCorners,
    foilMode: false,
    deepBlackThreshold: 0,
    boostContrast: false
  });
  return {
    id: uuidv4(),
    name,
    nickname: nickname || undefined,
    dataUrl: processedDataUrl,
    originalDataUrl: dataUrl,
    createdAt: new Date(),
    sourcePath: path
  };
}

/**
 * Recursive folder search for card images matching a list of card names.
 *
 * Matching (case-insensitive):
 * - Files are grouped by base name. Extension and "[Nickname]" are ignored for grouping,
 *   so "Moonshaker Cavalry.jpg", "Moonshaker Cavalry.png" and "Moonshaker Cavalry [Gallantmon].jpg"
 *   all belong to the card "Moonshaker Cavalry".
 * - A list line "Name [Nickname]" prefers the file with that exact nickname.
 * - One distinct version is used directly. Several distinct versions go to conflictCandidates
 *   so the user can choose one.
 *
 * Returns SearchResult with:
 * - processed: total card lines
 * - found: cards located and processed (nickname taken from the file)
 * - notFound: lines with no matching file
 * - conflicts / conflictCandidates: lines with more than one distinct version
 */
export async function folderSearchCards(
  cardNames: string[],
  dirHandle: any,
  onProgress?: (current: number, total: number) => void,
  fixCorners: boolean = true
): Promise<SearchResult> {
  const result: SearchResult = {
    processed: cardNames.length,
    found: [],
    notFound: [],
    conflicts: {},
    conflictCandidates: {}
  };

  // Map: base name (lowercase) -> files
  const fileIndex = new Map<string, FileEntry[]>();

  async function recursiveSearch(currentHandle: any, currentPath: string = '', maxDepth: number = 10): Promise<void> {
    if (maxDepth <= 0) return;

    try {
      for await (const entry of currentHandle.values()) {
        const fullPath = currentPath ? `${currentPath}/${entry.name}` : entry.name;

        if (entry.kind === 'file' && isSupportedImageFile(entry.name)) {
          const parsed = parseCardName(getFilenameStem(entry.name));
          const key = parsed.base.toLowerCase();
          if (!fileIndex.has(key)) {
            fileIndex.set(key, []);
          }
          fileIndex.get(key)!.push({
            filename: entry.name,
            path: fullPath,
            dirHandle: currentHandle,
            base: parsed.base,
            nickname: parsed.nickname
          });
        }

        if (entry.kind === 'directory') {
          try {
            const subHandle = await currentHandle.getDirectoryHandle(entry.name);
            await recursiveSearch(subHandle, fullPath, maxDepth - 1);
          } catch (err) {
            console.error(`Error accessing subdirectory ${fullPath}:`, err);
          }
        }
      }
    } catch (err) {
      console.error(`Error reading directory:`, err);
    }
  }

  try {
    await recursiveSearch(dirHandle);

    for (let i = 0; i < cardNames.length; i++) {
      const line = cardNames[i];
      if (onProgress) {
        onProgress(i, cardNames.length);
      }

      const wanted = parseCardName(line);
      if (!wanted.base) continue;

      const all = fileIndex.get(wanted.base.toLowerCase()) || [];
      if (all.length === 0) {
        result.notFound.push(line);
        continue;
      }

      // Prefer the exact nickname from the list line when it exists
      const exact = wanted.nickname
        ? all.filter(f => f.nickname.toLowerCase() === wanted.nickname.toLowerCase())
        : [];
      const candidates = exact.length > 0 ? exact : all;

      // Distinct versions = distinct nicknames. Same nickname in another extension counts as one.
      const distinctNicks = new Set(candidates.map(f => f.nickname.toLowerCase()));

      if (distinctNicks.size === 1) {
        const file = candidates[0];
        try {
          const card = await loadCardFromFile(
            file.dirHandle, file.filename, file.path, wanted.base, file.nickname, fixCorners
          );
          result.found.push(card);
        } catch (err) {
          console.error(`Error processing card ${line}:`, err);
          result.notFound.push(line);
        }
      } else {
        result.conflicts[line] = candidates.map(f => f.path);
        result.conflictCandidates![line] = candidates.map<ConflictCandidate>(f => ({
          filename: f.filename,
          path: f.path,
          nickname: f.nickname,
          dirHandle: f.dirHandle
        }));
      }
    }

    if (onProgress) {
      onProgress(cardNames.length, cardNames.length);
    }
  } catch (err) {
    console.error('Folder search error:', err);
  }

  return result;
}

/**
 * Parses textarea input (one card name per line) into array
 * Strips whitespace and filters empty lines
 */
export function parseCardNamesList(text: string): string[] {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0);
}
