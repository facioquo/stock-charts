import { Chart, registerables } from "chart.js";
import "chartjs-adapter-date-fns";
import annotationPlugin from "chartjs-plugin-annotation";

import { registerFinancialCharts } from "@facioquo/chartjs-chart-financial";

let initialized = false;

/**
 * Registers everything indy-charts needs with Chart.js: its core components, the annotation plugin, the
 * financial chart types, and the date-fns adapter. Call it before creating a chart; later calls do nothing.
 */
export function setupIndyCharts(): void {
  if (initialized) return;
  Chart.register(...registerables, annotationPlugin);
  registerFinancialCharts();
  initialized = true;
}
