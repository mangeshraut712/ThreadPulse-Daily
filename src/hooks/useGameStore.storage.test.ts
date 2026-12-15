import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGameStore } from "./useGameStore";

describe("offline storage failures", () => {
  beforeEach(() => {
    localStorage.clear();
    useGameStore.setState({ currentGame: null, isLoading: true, error: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens a round and accepts a solve when the browser blocks storage access", async () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage is disabled", "SecurityError");
    });

    await useGameStore.getState().refreshGame();
    expect(useGameStore.getState().error).toBeNull();
    const answer = useGameStore.getState().currentGame!.puzzle.answer;
    await expect(useGameStore.getState().submitGuess(answer)).resolves.toBe(true);
    expect(useGameStore.getState().currentGame?.playerState.completed).toBe(true);
  });

  it("accepts the solve in memory when local storage has reached its quota", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    });

    await useGameStore.getState().refreshGame();
    const answer = useGameStore.getState().currentGame!.puzzle.answer;
    await expect(useGameStore.getState().submitGuess(answer)).resolves.toBe(true);
    expect(useGameStore.getState().currentGame?.playerState.completed).toBe(true);
  });
});
