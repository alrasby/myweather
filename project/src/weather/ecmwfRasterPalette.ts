import type { RenderableColorScale } from "@openmeteo/weather-map-layer";

// Opacity ramps soften the low-intensity edge; thresholds, colours,
// spatial sampling and tile scheduling continue to use the same path.
export const RAIN = {
  type: "breakpoint" as const,
  unit: "mm/h",
  breakpoints: [0.12, 0.4, 0.9, 1.8, 3.5, 7, 12, 20],
  colors: [
    [176, 214, 248, 0],
    [72, 158, 236, 0.46],
    [22, 104, 214, 0.78],
    [14, 158, 86, 0.88],
    [190, 206, 22, 0.91],
    [255, 176, 0, 0.94],
    [224, 58, 26, 0.96],
    [132, 34, 176, 0.97],
  ],
} satisfies RenderableColorScale;

export const SNOW = {
  type: "breakpoint" as const,
  unit: "mm/h",
  breakpoints: [0.08, 0.25, 0.7, 1.6],
  colors: [
    [213, 229, 249, 0],
    [154, 204, 251, 0.54],
    [226, 243, 255, 0.86],
    [249, 253, 255, 0.95],
  ],
} satisfies RenderableColorScale;

export const CLOUD = {
  type: "breakpoint" as const,
  unit: "%",
  // Keep thin cloud invisible. Spread the rise in opacity across the
  // existing stops so dense masses retain shape without a hard-looking rim.
  breakpoints: [55, 70, 82, 90, 96, 100],
  colors: [
    [255, 255, 255, 0],
    [255, 255, 255, 0],
    [249, 252, 255, 0.14],
    [248, 251, 255, 0.30],
    [244, 249, 255, 0.48],
    [244, 249, 255, 0.60],
  ],
} satisfies RenderableColorScale;
