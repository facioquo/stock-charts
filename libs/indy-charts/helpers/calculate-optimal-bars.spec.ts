import { describe, expect, it } from "vitest";

import { calculateOptimalBars } from "./calculate-optimal-bars";

describe("calculateOptimalBars", () => {
  it("returns floor(width / pixelsPerBar) for typical widths", () => {
    expect(calculateOptimalBars(1920)).toBe(250);
  });

  it("clamps to minimum of 20 bars for narrow containers", () => {
    expect(calculateOptimalBars(50)).toBe(20);
  });

  it("clamps to maximum of 250 bars for very wide containers", () => {
    expect(calculateOptimalBars(5000)).toBe(250);
  });

  it("returns exactly 20 at the minimum boundary", () => {
    expect(calculateOptimalBars(100)).toBe(20);
  });

  it("returns exactly 250 at the maximum boundary", () => {
    expect(calculateOptimalBars(1250)).toBe(250);
  });

  it("accepts a custom pixelsPerBar argument", () => {
    expect(calculateOptimalBars(1920, 10)).toBe(192);
  });

  it("handles width of 0", () => {
    expect(calculateOptimalBars(0)).toBe(20);
  });

  it("common laptop width (1366px)", () => {
    expect(calculateOptimalBars(1366)).toBe(250);
  });

  it("tablet width (768px)", () => {
    expect(calculateOptimalBars(768)).toBe(153);
  });

  it("mobile width (375px)", () => {
    expect(calculateOptimalBars(375)).toBe(75);
  });

  it("falls back to default pixelsPerBar when 0 is provided", () => {
    // 0 falls back to the default of 5 pixels per bar.
    expect(calculateOptimalBars(1920, 0)).toBe(250);
  });

  it("falls back to default pixelsPerBar for negative values", () => {
    expect(calculateOptimalBars(1920, -3)).toBe(250);
  });

  it("falls back to default pixelsPerBar for NaN", () => {
    expect(calculateOptimalBars(1920, NaN)).toBe(250);
  });

  it("falls back to default pixelsPerBar for Infinity", () => {
    expect(calculateOptimalBars(1920, Infinity)).toBe(250);
  });

  it("returns minimum bars for negative containerWidth", () => {
    expect(calculateOptimalBars(-100)).toBe(20);
  });

  it("returns minimum bars for NaN containerWidth", () => {
    expect(calculateOptimalBars(NaN)).toBe(20);
  });

  it("returns minimum bars for Infinity containerWidth", () => {
    expect(calculateOptimalBars(Infinity)).toBe(20);
  });
});
