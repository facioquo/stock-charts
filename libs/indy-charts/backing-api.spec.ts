import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { parse } from "yaml";
import { describe, expect, it } from "vitest";

import type { Bar, IndicatorListing, IndicatorParamConfig } from "./config";

/**
 * Pins backing-api.yml to the exported types and the package manifest. `fieldsOf` binds each list to its
 * interface at compile time, so a new field fails `pnpm run typecheck` until the list names it, and then
 * fails here until the document does. `CandlestickShape` is wire-only, so its list is kept by hand.
 */

/** Binds a field list to an exported interface; the compile error names a missing or unknown field. */
function fieldsOf<T>() {
  return <K extends readonly (keyof T & string)[]>(
    keys: [Exclude<keyof T, K[number]>] extends [never]
      ? K
      : ["contract is missing a field", Exclude<keyof T, K[number]>]
  ): readonly string[] => keys as readonly string[];
}

const BAR_FIELDS = fieldsOf<Bar>()([
  "timestamp",
  "open",
  "high",
  "low",
  "close",
  "volume"
] as const);

const LISTING_FIELDS = fieldsOf<IndicatorListing>()([
  "name",
  "uiid",
  "legendTemplate",
  "endpoint",
  "category",
  "chartType",
  "order",
  "chartConfig",
  "parameters",
  "results"
] as const);

const PARAM_FIELDS = fieldsOf<IndicatorParamConfig>()([
  "displayName",
  "paramName",
  "dataType",
  "defaultValue",
  "minimum",
  "maximum"
] as const);

const here = fileURLToPath(new URL(".", import.meta.url));
const spec = parse(readFileSync(`${here}backing-api.yml`, "utf8")) as OpenApiDocument;
const manifest = JSON.parse(readFileSync(`${here}package.json`, "utf8")) as {
  files: string[];
  version: string;
};

interface SchemaObject {
  required?: string[];
  properties?: Record<string, unknown>;
  enum?: string[];
}

interface OpenApiDocument {
  info: { version: string };
  paths: Record<string, Record<string, { operationId?: string }>>;
  components: { schemas: Record<string, SchemaObject> };
}

const schemas = spec.components.schemas;
const propertiesOf = (name: string): string[] => Object.keys(schemas[name]?.properties ?? {});

describe("backing-api.yml ships with the package", () => {
  it("declares a version for the build to replace", () => {
    // Not compared with the package version: `changeset version` never touches this file, and the build
    // overwrites the value in the shipped copy.
    expect(spec.info.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("lists the agent guide among the packed files", () => {
    // Does not prove the build emitted `dist/llms.txt`.
    expect(manifest.files).toContain("llms.md");
  });
});

describe("backing-api.yml documents the operations the client calls", () => {
  it("covers the ApiClient methods, with the batch as the optional fourth", () => {
    const operations = Object.values(spec.paths)
      .flatMap((methods) => Object.values(methods))
      .map((operation) => operation.operationId)
      .sort();

    expect(operations).toEqual([
      "getIndicatorBatch",
      "getIndicatorCatalog",
      "getIndicatorData",
      "getQuotes"
    ]);
  });

  it("names the indicator path consistently with its parameter", () => {
    // The path template and its parameter must use the same name.
    const [indicatorPath] = Object.keys(spec.paths).filter((p) => p.includes("{"));
    expect(indicatorPath).toBe("/{indicatorPath}");
  });
});

describe("schema shapes match the exported types", () => {
  it("Bar carries the OHLCV fields the client requires", () => {
    expect(schemas.Bar?.required).toEqual(BAR_FIELDS);
  });

  it("IndicatorListing marks every declared property required", () => {
    // `chartConfig` is required too: it is nullable, not optional.
    expect(schemas.IndicatorListing?.required).toEqual(propertiesOf("IndicatorListing"));
  });

  it("IndicatorListing declares every field the picker reads", () => {
    expect(propertiesOf("IndicatorListing")).toEqual(LISTING_FIELDS);
  });

  it("IndicatorParamConfig declares what the client sends as query parameters", () => {
    expect(propertiesOf("IndicatorParamConfig")).toEqual(PARAM_FIELDS);
  });

  it("chartType admits only the two panes the library renders", () => {
    expect(schemas.IndicatorListing?.properties?.chartType).toMatchObject({
      enum: ["overlay", "oscillator"]
    });
  });

  it("CandlestickShape declares the metrics the candle description promises", () => {
    // Wire-only, so this list has no type to bind to.
    expect(schemas.CandlestickShape?.required).toEqual([
      "size",
      "body",
      "upperWick",
      "lowerWick",
      "bodyPct",
      "upperWickPct",
      "lowerWickPct",
      "isBullish",
      "isBearish"
    ]);
  });
});
