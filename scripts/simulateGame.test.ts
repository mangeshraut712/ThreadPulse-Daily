import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hintsFromPuzzleSource } from "./simulateGame.mjs";

describe("simulateGame puzzle parsing", () => {
  it("reads each puzzle's three hint sentences", () => {
    const source = readFileSync(resolve(import.meta.dirname, "../src/data/puzzleBank.ts"), "utf8");
    expect(hintsFromPuzzleSource(source, "p001")).toEqual([
      "This post type usually gets people saying, 'I needed this today.'",
      "It often features strangers helping each other with no strings attached.",
      "Common in communities focused on kindness and uplifting stories.",
    ]);
  });
});
