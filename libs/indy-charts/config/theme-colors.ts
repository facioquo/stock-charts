import { type ChartSettings } from "./types";

/** Theme colors for the chart's own elements. */
export interface ThemeColors {
  /** Axis labels and annotations. */
  text: string;
  /** Backdrop of axis labels and annotations. */
  background: string;
  grid: string;
}

/**
 * Get the element colors for the theme in `settings`.
 *
 * @example
 * getThemeColors({ isDarkTheme: true, showTooltips: true });
 * // { text: '#808080', background: '#12131680', grid: '#2E2E2E' }
 */
export function getThemeColors(settings: ChartSettings): ThemeColors {
  const defaults = settings.isDarkTheme ? DARK_COLORS : LIGHT_COLORS;
  if (settings.background) {
    return { ...defaults, background: settings.background };
  }
  return defaults;
}

const LIGHT_COLORS: ThemeColors = {
  text: "#121316",
  background: "#FAF9FD90",
  grid: "#E0E0E0"
};

const DARK_COLORS: ThemeColors = {
  text: "#808080",
  background: "#12131680",
  grid: "#2E2E2E"
};
