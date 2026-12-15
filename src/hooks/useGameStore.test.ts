import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGameStore } from "./useGameStore";
import { STORAGE_KEYS, writeStreak } from "../core/playerProgress";

describe("useGameStore", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    localStorage.clear();
    useGameStore.setState({ currentGame: null, isLoading: true, error: null });
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-23T15:00:00Z"));
  });

  it("keeps a newer tab's solved day when an older round finishes late", async () => {
    await useGameStore.getState().refreshGame();
    const answer = useGameStore.getState().currentGame?.puzzle.answer ?? "";
    vi.setSystemTime(new Date("2026-10-24T01:00:00Z"));
    const newer = { lastSolvedDay: "2026-10-24", streakDays: 5 };
    writeStreak(localStorage, newer);

    await useGameStore.getState().submitGuess(answer);

    expect(useGameStore.getState().currentGame?.playerState.completed).toBe(true);
    expect(useGameStore.getState().currentGame?.playerState.streak).toBe(5);
    // The time penalty is capped at 35 and the five-day streak adds two points.
    expect(useGameStore.getState().currentGame?.playerState.score).toBe(67);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.streak) ?? "null")).toEqual(newer);
  });

  it("keeps guesses after a refresh and rejects another round after a solve", async () => {
    await useGameStore.getState().refreshGame();
    const answer = useGameStore.getState().currentGame?.puzzle.answer;
    expect(answer).toBeTruthy();

    await useGameStore.getState().submitGuess("!!!");
    expect(useGameStore.getState().currentGame?.playerState.guesses).toHaveLength(0);

    await useGameStore.getState().submitGuess("not-the-answer");
    await useGameStore.getState().refreshGame();
    expect(useGameStore.getState().currentGame?.playerState.guesses).toHaveLength(1);
    expect(useGameStore.getState().isLoading).toBe(false);

    await useGameStore.getState().submitGuess(answer ?? "");
    const solvedGuesses = useGameStore.getState().currentGame?.playerState.guesses.length ?? 0;
    expect(solvedGuesses).toBeGreaterThan(1);
    expect(useGameStore.getState().currentGame?.playerState.completed).toBe(true);
    expect(useGameStore.getState().currentGame?.playerState.score).toBeGreaterThanOrEqual(5);

    await useGameStore.getState().refreshGame();
    await useGameStore.getState().submitGuess("another try");
    expect(useGameStore.getState().currentGame?.playerState.completed).toBe(true);
    expect(useGameStore.getState().currentGame?.playerState.guesses).toHaveLength(solvedGuesses);
    expect(localStorage.getItem(STORAGE_KEYS.progress)).toContain(answer);
  });

  it("scores the streak day earned by today's solve", async () => {
    writeStreak(localStorage, { lastSolvedDay: "2026-10-22", streakDays: 1 });
    await useGameStore.getState().refreshGame();
    expect(useGameStore.getState().currentGame?.playerState.streak).toBe(1);

    const answer = useGameStore.getState().currentGame?.puzzle.answer ?? "";
    await useGameStore.getState().submitGuess(answer);

    const solved = useGameStore.getState().currentGame?.playerState;
    expect(solved?.completed).toBe(true);
    expect(solved?.streak).toBe(2);
    expect(solved?.score).toBe(101);

    await useGameStore.getState().refreshGame();
    expect(useGameStore.getState().currentGame?.playerState.score).toBe(101);
    expect(useGameStore.getState().currentGame?.playerState.streak).toBe(2);
  });

  it.each([
    [5_999, 100],
    [6_000, 99],
    [11_999, 99],
    [12_000, 98],
  ])("scores a solve after %i ms as %i points", async (elapsedMs, expectedScore) => {
    await useGameStore.getState().refreshGame();
    const answer = useGameStore.getState().currentGame?.puzzle.answer ?? "";
    vi.setSystemTime(new Date(Date.now() + elapsedMs));

    expect(await useGameStore.getState().submitGuess(answer)).toBe(true);
    expect(useGameStore.getState().currentGame?.playerState.score).toBe(expectedScore);
  });

  it("does not apply a time penalty before six full seconds have elapsed", async () => {
    await useGameStore.getState().refreshGame();
    const answer = useGameStore.getState().currentGame?.puzzle.answer ?? "";
    vi.setSystemTime(new Date("2026-10-23T15:00:05.600Z"));
    await useGameStore.getState().submitGuess(answer);

    expect(useGameStore.getState().currentGame?.playerState.completed).toBe(true);
    expect(useGameStore.getState().currentGame?.playerState.score).toBe(100);
  });

  it("does not display a streak that was already broken", async () => {
    writeStreak(localStorage, { lastSolvedDay: "2026-10-01", streakDays: 12 });
    await useGameStore.getState().refreshGame();
    expect(useGameStore.getState().currentGame?.playerState.streak).toBe(0);
  });

  it("rejects a clue that contains the answer and accepts a different clue", async () => {
    await useGameStore.getState().refreshGame();
    const answer = useGameStore.getState().currentGame?.puzzle.answer ?? "";
    const leaked = await useGameStore.getState().submitClue(`pretty sure it is ${answer} today`);
    expect(leaked).toBe(false);
    expect(useGameStore.getState().error).toMatch(/answer/i);

    const accepted = await useGameStore.getState().submitClue("both players notice the pattern");
    expect(accepted).toBe(true);
    expect(useGameStore.getState().currentGame?.communityClues).toHaveLength(1);
  });
});
