import type { IndicatorSelection } from "../config";

/**
 * Replaces the `[P1]`, `[P2]`, … tokens in a selection's label and result labels with its parameter
 * values. Mutates the selection and returns it.
 */
export function applySelectionTokens(selection: IndicatorSelection): IndicatorSelection {
  selection.params.forEach((param, index) => {
    if (param.value == null) return;

    const token = new RegExp(`\\[P${String(index + 1)}\\]`, "g");
    const valueText = String(param.value);

    selection.label = selection.label.replace(token, valueText);

    selection.results.forEach((result) => {
      result.label = result.label.replace(token, valueText);
    });
  });

  return selection;
}
