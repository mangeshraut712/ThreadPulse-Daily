import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { useGameStore } from "./hooks/useGameStore";

vi.mock("./utils/devvitBridge", () => ({
  devvitBridge: { reportGameComplete: vi.fn() },
}));

describe("share clipboard feedback", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    [true, 2000, /result copied to clipboard/i],
    [false, 2500, /couldn't copy the result/i],
  ] as const)("keeps feedback for the latest clipboard attempt (success: %s)", async (success, duration, message) => {
    const clipboard = vi.fn().mockImplementation(async () => {
      if (!success) throw new Error("synthetic clipboard rejection");
    });
    const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: clipboard } });
    try {
      render(<App />);
      const answer = useGameStore.getState().currentGame?.puzzle.answer;
      if (!answer) throw new Error("Local puzzle failed to initialize");
      await act(async () => { await useGameStore.getState().submitGuess(answer); });
      act(() => vi.advanceTimersByTime(1200));

      const copy = screen.getByRole("button", { name: "Copy result" });
      copy.focus();
      await act(async () => { fireEvent.click(copy); });
      expect(copy).toHaveFocus();
      expect(screen.getByText(message)).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(1000));

      await act(async () => { fireEvent.click(copy); });
      expect(clipboard).toHaveBeenCalledTimes(2);
      act(() => vi.advanceTimersByTime(duration - 999));
      expect(screen.getByText(message)).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(999));
      expect(screen.queryByText(message)).not.toBeInTheDocument();
      expect(copy).toHaveFocus();
    } finally {
      if (descriptor) Object.defineProperty(navigator, "clipboard", descriptor);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  });
});
