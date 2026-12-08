/**
 * Prepares a card image for printing on transparent vinyl.
 * Near-white pixels become transparent (alpha 0), so no ink is laid down there and
 * the foil card underneath shows through. Colors are boosted for ink on film.
 */
export interface VinylProcessOptions {
  saturation?: number;   // 1 = unchanged, >1 = more saturated
  whiteLow?: number;     // channel value where whiteness starts (0-255)
  whiteHigh?: number;    // channel value where a pixel is fully white (0-255)
}

export async function processVinylCard(
  dataUrl: string,
  options: VinylProcessOptions = {}
): Promise<string> {
  const saturation = options.saturation ?? 1.2;
  const whiteLow = options.whiteLow ?? 215;
  const whiteHigh = options.whiteHigh ?? 240;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imageData.data;

      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const minC = Math.min(r, g, b);
        const maxC = Math.max(r, g, b);
        const chroma = maxC - minC;

        // Whiteness: bright and low-chroma. Pastel colors keep some alpha.
        const brightness = Math.min(1, Math.max(0, (minC - whiteLow) / (whiteHigh - whiteLow)));
        const grayness = Math.min(1, Math.max(0, 1 - chroma / 30));
        const whiteness = brightness * grayness;

        if (whiteness > 0) {
          d[i + 3] = Math.round(d[i + 3] * (1 - whiteness));
        }

        // Saturation boost around the pixel's mean (keeps gray pixels gray)
        const mean = (r + g + b) / 3;
        d[i] = Math.min(255, Math.max(0, Math.round(mean + (r - mean) * saturation)));
        d[i + 1] = Math.min(255, Math.max(0, Math.round(mean + (g - mean) * saturation)));
        d[i + 2] = Math.min(255, Math.max(0, Math.round(mean + (b - mean) * saturation)));
      }

      ctx.putImageData(imageData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
