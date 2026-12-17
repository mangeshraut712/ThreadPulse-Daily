import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Bridge = typeof import("./devvitBridge").devvitBridge;

const parentPostMessage = vi.fn();
const originalParent = window.parent;

async function loadBridge(insideFrame: boolean, ancestor = "https://www.reddit.com"): Promise<Bridge> {
  vi.resetModules();
  Object.defineProperty(window, "parent", {
    configurable: true,
    value: insideFrame ? { postMessage: parentPostMessage } : window,
  });
  Object.defineProperty(window.location, "ancestorOrigins", {
    configurable: true,
    value: insideFrame ? [ancestor] : [],
  });
  return (await import("./devvitBridge")).devvitBridge;
}

function receive(origin: string, data: unknown) {
  window.dispatchEvent(new MessageEvent("message", { origin, data }));
}

beforeEach(() => {
  parentPostMessage.mockReset();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-04T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(window, "parent", { configurable: true, value: originalParent });
});

describe("devvitBridge outside Reddit", () => {
  it("is a no-op when the page is not framed", async () => {
    const bridge = await loadBridge(false);
    expect(bridge.isInsideReddit).toBe(false);
    bridge.requestLeaderboard();
    expect(parentPostMessage).not.toHaveBeenCalled();
  });
});

describe("devvitBridge inside Reddit", () => {
  it("posts validated game results to the trusted parent origin", async () => {
    const bridge = await loadBridge(true);
    expect(bridge.isInsideReddit).toBe(true);

    bridge.reportGameComplete(99.6, 3, 7, "2026-03-03");

    expect(parentPostMessage).toHaveBeenCalledWith(
      {
        type: "devvit-message",
        data: { message: { type: "GAME_COMPLETE", data: { score: 100, guesses: 3, streak: 7, dayKey: "2026-03-03" } } },
      },
      "https://www.reddit.com"
    );
  });

  it("drops out-of-range results and falls back to today for a bad day key", async () => {
    const bridge = await loadBridge(true);

    bridge.reportGameComplete(500, 3, 1);
    bridge.reportGameComplete(10, 7, 1);
    expect(parentPostMessage).not.toHaveBeenCalled();

    bridge.requestLeaderboard("2026-02-30");
    expect(parentPostMessage.mock.calls[0][0].data.message).toEqual({
      type: "GET_LEADERBOARD",
      data: { dayKey: "2026-03-04" },
    });
  });

  it("only submits clues that pass validation", async () => {
    const bridge = await loadBridge(true);

    bridge.submitClue("see https://example.com now");
    bridge.submitClue("short");
    expect(parentPostMessage).not.toHaveBeenCalled();

    bridge.submitClue("  Rhymes with the moon  ", "2026-03-04");
    expect(parentPostMessage.mock.calls[0][0].data.message).toEqual({
      type: "SUBMIT_CLUE",
      data: { clueText: "Rhymes with the moon", dayKey: "2026-03-04" },
    });
  });

  it("does not post when the parent origin is untrusted", async () => {
    const bridge = await loadBridge(true, "https://evil.example");
    bridge.requestLeaderboard();
    expect(parentPostMessage).not.toHaveBeenCalled();
  });

  it("delivers trusted, well-formed messages to subscribed handlers only", async () => {
    const bridge = await loadBridge(true);
    const handler = vi.fn();
    bridge.on("LEADERBOARD", handler);

    receive("https://www.reddit.com", JSON.stringify({ type: "LEADERBOARD", data: { top: [] } }));
    receive("https://evil.example", { type: "LEADERBOARD" });
    receive("https://www.reddit.com", "{not json");
    receive("https://www.reddit.com", { type: "bad type!" });
    receive("https://www.reddit.com", null);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ type: "LEADERBOARD", data: { top: [] } });

    bridge.off("LEADERBOARD", handler);
    receive("https://www.reddit.com", { type: "LEADERBOARD" });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
