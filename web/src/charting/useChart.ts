import { useSyncExternalStore } from "react";

import { ChartController, type ChartState } from "./chartController";

/** Built on first use, after `setupIndyCharts()` runs in `main.tsx`. */
let instance: ChartController | undefined;

export function getChartController(): ChartController {
  instance ??= new ChartController();
  return instance;
}

export function useChartState(): ChartState {
  const controller = getChartController();
  return useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
}
