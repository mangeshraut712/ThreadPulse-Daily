import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { GameBoard } from "./GameBoard";
import type { DailyGameState } from "../types";

function gameState(): DailyGameState {
  return {
    dayKey: "2026-10-23",
    puzzle: {
      id: "p012",
      answer: "karma",
      category: "platform",
      title: "Reputation Points",
      hints: ["First hint stays visible.", "Second hint is locked.", "Third hint stays locked."],
      difficulty: 0.4,
      subredditTags: ["r/help"],
      createdAt: new Date("2026-10-23T00:00:00Z"),
    },
    playerState: {
      guesses: [],
      hintsUnlocked: 1,
      score: 0,
      completed: false,
      timeStarted: new Date("2026-10-23T00:00:00Z"),
      streak: 0,
    },
    communityClues: [
      {
        id: "clue-1",
        text: "It shows up on your profile.",
        author: "neighbor",
        upvotes: 2,
        modBoost: 0,
        aiAnalysis: {
          sentiment: 0,
          creativity: 0.5,
          difficulty: 0.4,
          engagement_prediction: 0.4,
          toxicity_score: 0,
          quality_score: 0.6,
        },
        createdAt: new Date("2026-10-23T00:00:00Z"),
        approved: true,
      },
    ],
    viewerVotes: {},
    timestamp: new Date("2026-10-23T00:00:00Z"),
  };
}

describe("GameBoard", () => {
  it("labels the guess field and does not reveal the answer early", () => {
    render(
      <GameBoard
        gameState={gameState()}
        onGuessSubmit={vi.fn()}
        onHintUnlock={vi.fn()}
        onClueSubmit={vi.fn()}
      />
    );

    expect(screen.getByLabelText("Your guess")).toBeInTheDocument();
    expect(screen.queryByText(/karma/i)).not.toBeInTheDocument();
  });

  it("focuses the clue field when the composer opens from the keyboard", async () => {
    const user = userEvent.setup();
    const onClueSubmit = vi.fn();
    render(
      <GameBoard
        gameState={gameState()}
        onGuessSubmit={vi.fn()}
        onHintUnlock={vi.fn()}
        onClueSubmit={onClueSubmit}
      />
    );

    expect(screen.getByLabelText("Your guess")).toHaveFocus();
    screen.getByRole("button", { name: "Contribute a clue" }).focus();
    await user.keyboard("{Enter}");

    const input = screen.getByRole("textbox", { name: "Community clue" });
    expect(input).toHaveFocus();
    await user.keyboard("Local test clue{Enter}");
    expect(onClueSubmit).toHaveBeenCalledExactlyOnceWith("Local test clue");
  });

  it("announces a duplicate guess and unlocks the next hint from the keyboard", async () => {
    const user = userEvent.setup();
    const onGuessSubmit = vi.fn();
    const onHintUnlock = vi.fn();
    const state = gameState();
    state.playerState.guesses = [
      {
        text: "upvote",
        timestamp: new Date("2026-10-23T00:10:00Z"),
        hintsUsed: 1,
        correct: false,
      },
    ];

    render(
      <GameBoard
        gameState={state}
        onGuessSubmit={onGuessSubmit}
        onHintUnlock={onHintUnlock}
        onClueSubmit={vi.fn()}
      />
    );

    await user.type(screen.getByLabelText("Your guess"), "upvote");
    await user.click(screen.getByRole("button", { name: "Submit guess" }));
    expect(onGuessSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/already tried/i);

    const unlock = screen.getByRole("button", { name: /unlock hint 2/i });
    unlock.focus();
    await user.keyboard("{Enter}");
    expect(onHintUnlock).toHaveBeenCalledTimes(1);
  });

  it("shows the signed total of a downvoted clue", () => {
    const saved = gameState();
    saved.communityClues[0].upvotes = -1;
    saved.viewerVotes = { "clue-1": "down" };
    render(
      <GameBoard gameState={saved} onGuessSubmit={vi.fn()} onHintUnlock={vi.fn()} onClueSubmit={vi.fn()} />
    );

    expect(screen.getByText("-1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Downvote clue by neighbor" })).toHaveAttribute("aria-pressed", "true");
  });

  it("votes on a clue with a pressed state", async () => {
    const user = userEvent.setup();
    const onClueVote = vi.fn();
    render(
      <GameBoard
        gameState={gameState()}
        onGuessSubmit={vi.fn()}
        onHintUnlock={vi.fn()}
        onClueSubmit={vi.fn()}
        onClueVote={onClueVote}
      />
    );

    await user.click(screen.getByRole("button", { name: "Upvote clue by neighbor" }));
    expect(onClueVote).toHaveBeenCalledWith("clue-1", "up");
  });

  it("does not claim the previous hint is locked when it is already open", () => {
    const state = gameState();
    state.playerState.completed = true;
    state.playerState.hintsUnlocked = 1;
    state.playerState.guesses = [
      {
        text: "karma",
        timestamp: new Date("2026-10-23T00:10:00Z"),
        hintsUsed: 1,
        correct: true,
      },
    ];

    render(
      <GameBoard
        gameState={state}
        onGuessSubmit={vi.fn()}
        onHintUnlock={vi.fn()}
        onClueSubmit={vi.fn()}
      />
    );

    const hints = document.querySelectorAll(".hint-item");
    expect(hints[1]?.textContent).not.toMatch(/unlock the previous hint first/i);
    expect(hints[2]?.textContent).toMatch(/unlock the previous hint first/i);
  });

  it.each(["refused", "failed"])("keeps a clue when submission is %s", async (result) => {
    const user = userEvent.setup();
    const onClueSubmit = result === "failed"
      ? vi.fn().mockRejectedValue(new Error("offline"))
      : vi.fn().mockResolvedValue(false);
    render(
      <GameBoard
        gameState={gameState()}
        onGuessSubmit={vi.fn()}
        onHintUnlock={vi.fn()}
        onClueSubmit={onClueSubmit}
      />
    );

    await user.click(screen.getByRole("button", { name: "Contribute a clue" }));
    const clue = "the answer is karma today";
    await user.type(screen.getByLabelText("Community clue"), clue);
    await user.click(screen.getByRole("button", { name: "Submit clue" }));

    if (result === "failed") expect(await screen.findByRole("alert")).toHaveTextContent(/try again/i);
    expect(onClueSubmit).toHaveBeenCalledWith(clue);
    expect(screen.getByLabelText("Community clue")).toHaveValue(clue);
  });
});

it("adapts advice without unlocking hints or carrying misses across levels", () => {
  const game = gameState();
  const unlock = vi.fn();
  const board = () => <GameBoard gameState={game} onGuessSubmit={vi.fn()}
    onHintUnlock={unlock} onClueSubmit={vi.fn()} />;
  const { rerender } = render(board());
  expect(screen.queryByText(/Coach ·/)).toBeNull();
  const miss = { text: "wrong", correct: false, hintsUsed: 1, timestamp: new Date() };
  game.playerState.guesses = [miss];
  rerender(board());
  expect(screen.getByText(/different meaning/)).toBeInTheDocument();
  game.playerState.guesses = [miss, { ...miss, text: "again" }];
  rerender(board());
  expect(screen.getByText(/Consider hint 2/)).toBeInTheDocument();
  expect(screen.queryByText("Second hint is locked.")).toBeNull();
  expect(unlock).not.toHaveBeenCalled();
  game.playerState.hintsUnlocked = 2;
  rerender(board());
  expect(screen.queryByText(/Coach ·/)).toBeNull();
  game.playerState.guesses = [...game.playerState.guesses, { ...miss, text: "more", hintsUsed: 2 }];
  rerender(board());
  expect(screen.getByText(/Consider hint 3/)).toBeInTheDocument();
  game.playerState.completed = true;
  rerender(board());
  expect(screen.queryByText(/Coach ·/)).toBeNull();
});
