import { useMemo } from "react";
import type { DailyGameState } from "../types";

// Estimate the chance of solving before the last guess at this hint level.
// Beta-Bernoulli posterior predictive: P(all n miss) = product((b+i)/(a+b+i)).
// The two pseudo-observations are a heuristic prior, not calibrated player odds.
export function useAIAdaptive(game: DailyGameState, guessesLeft: number) {
  const { guesses, hintsUnlocked, completed, streak } = game.playerState;
  const { difficulty, hints } = game.puzzle;
  return useMemo(() => {
    if (completed || guessesLeft <= 0) return null;
    const misses = guesses.filter(g => !g.correct && g.hintsUsed === hintsUnlocked).length;
    if (!misses) return null;

    const prior = Math.max(0.1, Math.min(0.9, 0.55 - difficulty * 0.4 + Math.min(streak, 5) * 0.04));
    const a = 2 * prior;
    const b = 2 - a + misses;
    let allMiss = 1;
    for (let i = 0; i < guessesLeft - 1; i++) {
      allMiss *= (b + i) / (a + b + i);
    }
    if (allMiss >= 0.5 && hintsUnlocked < Math.min(3, hints.length)) {
      return `Consider hint ${hintsUnlocked + 1} before your next guess. It costs 15 points.`;
    }
    return hintsUnlocked > 1
      ? "Look for one word that fits all the open hints together."
      : "Try a different meaning of the first hint before spending points.";
  }, [completed, guesses, guessesLeft, hintsUnlocked, difficulty, hints.length, streak]);
}
