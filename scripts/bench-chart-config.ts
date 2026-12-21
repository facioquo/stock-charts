/**
 * Chart Performance Benchmark Script
 * Part of issue #414 - Hardening Chart Testing Strategy
 * Micro-benchmark large dataset config building
 */

import { randomInt } from "node:crypto";

interface TestQuote {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface TestCase {
  name: string;
  count: number;
  threshold: number;
}

interface TestResult extends TestCase {
  averageDuration: number;
  minDuration: number;
  maxDuration: number;
  passed: boolean;
}

// Performance thresholds (in milliseconds)
const PERFORMANCE_THRESHOLDS = {
  SMALL_DATASET: 50, // 100 data points
  MEDIUM_DATASET: 100, // 1K data points
  LARGE_DATASET: 250, // 5K data points
  HUGE_DATASET: 500 // 10K data points
};

// Secure-ish PRNG helper (not for cryptography, but avoids Math.random flagged by static analysis).
function randFloat(min: number, max: number): number {
  // randomInt is inclusive of min and exclusive of max
  const range = 1_000_000;
  const fraction = randomInt(0, range) / range;
  return min + fraction * (max - min);
}

/** Generate a random-walk quote series */
function generateTestQuotes(count: number): TestQuote[] {
  const quotes: TestQuote[] = [];
  const startDate = new Date("2020-01-01");
  let price = 100;

  for (let i = 0; i < count; i++) {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + i);

    price *= 1 + randFloat(-0.02, 0.02); // ±2%

    quotes.push({
      date: date.toISOString().slice(0, 10),
      open: price,
      high: price * (1 + randFloat(0, 0.02)),
      low: price * (1 - randFloat(0, 0.02)),
      close: price,
      volume: Math.floor(randFloat(0, 1) * 1_000_000) + 500_000
    });
  }

  return quotes;
}

/** Mock ChartService for performance testing */
class MockChartService {
  allQuotes: TestQuote[] = [];
  currentBarCount = 200;

  getOverlayChartConfig(): { config: object; duration: number } {
    const startTime = performance.now();

    // Simulate chart config generation
    const quotes = this.allQuotes.slice(-this.currentBarCount);

    const priceDataset = {
      label: "Price",
      data: quotes.map((q) => ({ x: q.date, o: q.open, h: q.high, l: q.low, c: q.close })),
      type: "candlestick",
      borderColor: "#007bff"
    };

    const volumeDataset = {
      label: "Volume",
      data: quotes.map((q) => ({ x: q.date, y: q.volume })),
      type: "bar",
      backgroundColor: "#6c757d80"
    };

    const config = {
      type: "line",
      data: {
        labels: quotes.map((q) => q.date),
        datasets: [priceDataset, volumeDataset]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { type: "time", time: { unit: "day" } },
          y: { type: "linear", position: "left" },
          volume: { type: "linear", position: "right", grid: { display: false } }
        },
        plugins: {
          legend: { display: true },
          tooltip: { mode: "index" }
        }
      }
    };

    return { config, duration: performance.now() - startTime };
  }

  addIndicatorData(indicatorCount = 3): object[] {
    const indicators: object[] = [];

    for (let i = 0; i < indicatorCount; i++) {
      indicators.push({
        label: `Indicator ${String(i + 1)}`,
        data: this.allQuotes.map((quote) => ({ x: quote.date, y: randFloat(0, 100) })),
        borderColor: `hsl(${String(i * 60)}, 70%, 50%)`
      });
    }

    return indicators;
  }
}

function runBenchmark(): void {
  console.log("🚀 Starting Chart Performance Benchmark...\n");

  const testCases: TestCase[] = [
    { name: "Small Dataset", count: 100, threshold: PERFORMANCE_THRESHOLDS.SMALL_DATASET },
    { name: "Medium Dataset", count: 1000, threshold: PERFORMANCE_THRESHOLDS.MEDIUM_DATASET },
    { name: "Large Dataset", count: 5000, threshold: PERFORMANCE_THRESHOLDS.LARGE_DATASET },
    { name: "Huge Dataset", count: 10000, threshold: PERFORMANCE_THRESHOLDS.HUGE_DATASET }
  ];

  const results: TestResult[] = [];

  for (const testCase of testCases) {
    console.log(`📊 Testing ${testCase.name} (${String(testCase.count)} data points)`);

    const service = new MockChartService();
    service.allQuotes = generateTestQuotes(testCase.count);

    // Warm up
    service.getOverlayChartConfig();

    // Run multiple iterations for average
    const iterations = 10;
    const durations: number[] = [];

    for (let i = 0; i < iterations; i++) {
      durations.push(service.getOverlayChartConfig().duration);
    }

    const averageDuration = durations.reduce((a, b) => a + b, 0) / iterations;
    const minDuration = Math.min(...durations);
    const maxDuration = Math.max(...durations);
    const passed = averageDuration <= testCase.threshold;

    console.log(
      `  ${passed ? "✅" : "❌"} Average: ${averageDuration.toFixed(2)}ms (threshold: ${String(testCase.threshold)}ms)`
    );
    console.log(`     Min: ${minDuration.toFixed(2)}ms, Max: ${maxDuration.toFixed(2)}ms\n`);

    results.push({ ...testCase, averageDuration, minDuration, maxDuration, passed });
  }

  // Test with multiple indicators
  console.log("📈 Testing with Multiple Indicators (1000 points + 5 indicators)");
  const complexService = new MockChartService();
  complexService.allQuotes = generateTestQuotes(1000);

  const complexStart = performance.now();
  complexService.getOverlayChartConfig();
  complexService.addIndicatorData(5);
  const complexDuration = performance.now() - complexStart;
  const complexPassed = complexDuration <= 200; // 200ms threshold for complex charts
  const complexStatus = complexPassed ? "✅" : "❌";

  console.log(
    `  ${complexStatus} Complex chart: ${complexDuration.toFixed(2)}ms (threshold: 200ms)\n`
  );

  // Memory usage test
  console.log("💾 Memory Usage Test");
  const memStart = process.memoryUsage();
  const hugeService = new MockChartService();
  hugeService.allQuotes = generateTestQuotes(50000); // 50K points
  hugeService.getOverlayChartConfig();
  const memEnd = process.memoryUsage();

  const memoryIncrease = (memEnd.heapUsed - memStart.heapUsed) / 1024 / 1024;
  console.log(`  Memory increase: ${memoryIncrease.toFixed(2)} MB\n`);

  // Summary
  console.log("📋 Benchmark Summary");
  console.log("==================");

  const allPassed = results.every((r) => r.passed) && complexPassed;
  console.log(`${allPassed ? "✅" : "❌"} Overall: ${allPassed ? "PASSED" : "FAILED"}`);

  for (const result of results) {
    console.log(
      `${result.passed ? "✅" : "❌"} ${result.name}: ${result.averageDuration.toFixed(2)}ms`
    );
  }

  console.log(`${complexStatus} Complex Chart: ${complexDuration.toFixed(2)}ms`);

  if (!allPassed) {
    console.log(
      "\n⚠️  Some benchmarks failed. Consider optimizing chart configuration generation."
    );
    process.exit(1);
  }
  console.log("\n🎉 All performance benchmarks passed!");
}

if (process.env["SKIP_PERFORMANCE_TESTS"] === "true") {
  console.log("⏭️  Performance tests skipped (SKIP_PERFORMANCE_TESTS=true)");
} else {
  runBenchmark();
}
