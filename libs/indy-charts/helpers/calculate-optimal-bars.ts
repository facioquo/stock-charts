const DEFAULT_PIXELS_PER_BAR = 5;

export const MIN_BARS = 20;

/** More bars than this are hard to read and slow to draw. */
const MAX_BARS = 250;

/**
 * The number of bars that fits a container, clamped to 20 to 250.
 *
 * @param containerWidth - Available width in pixels.
 * @param pixelsPerBar - Pixels per candlestick bar (default 5).
 */
export function calculateOptimalBars(
  containerWidth: number,
  pixelsPerBar: number = DEFAULT_PIXELS_PER_BAR
): number {
  if (!Number.isFinite(pixelsPerBar) || pixelsPerBar <= 0) {
    pixelsPerBar = DEFAULT_PIXELS_PER_BAR;
  }

  if (!Number.isFinite(containerWidth) || containerWidth <= 0) {
    return MIN_BARS;
  }

  const calculated = Math.floor(containerWidth / pixelsPerBar);
  return Math.max(MIN_BARS, Math.min(MAX_BARS, calculated));
}
