import { ManagedGame } from '../types';
import { formatHoursShort } from './defaults';

export interface HourPlan {
  /** Hours on Steam now: what the user entered plus what was logged since. null = never entered */
  current: number | null;
  /** current + remaining. null without a limit or without current hours */
  target: number | null;
  /** Hours left to run. null = no limit; zero or less = done */
  remaining: number | null;
  /** Hours run since the limit was set */
  used: number;
}

/** What the user can type in; the other values follow from it. */
export type HourPlanField = 'current' | 'target' | 'remaining';

export function getHourPlan(game: ManagedGame, loggedSeconds: number): HourPlan {
  const logged = loggedSeconds / 3600;
  const used = logged - (game.limitFromHours ?? 0);
  const current = game.startHours == null ? null : game.startHours + logged;
  const remaining = game.hourLimit == null ? null : game.hourLimit - used;
  const target = current == null || remaining == null ? null : current + remaining;
  return { current, target, remaining, used };
}

/** Applies one typed value and returns the changed game. null clears the value. */
export function editHourPlan(
  game: ManagedGame,
  loggedSeconds: number,
  field: HourPlanField,
  value: number | null
): ManagedGame {
  const logged = loggedSeconds / 3600;
  const plan = getHourPlan(game, loggedSeconds);

  if (field === 'current') {
    if (value == null) return { ...game, startHours: undefined };
    const next = { ...game, startHours: value - logged };
    // Correcting the current hours keeps the target; entering them for the first time keeps the hours to run
    return plan.target == null ? next : withRemaining(next, logged, plan.target - value);
  }
  if (value == null) {
    return withRemaining(game, logged, null);
  }
  return withRemaining(game, logged, field === 'target' ? value - (plan.current ?? 0) : value);
}

function withRemaining(game: ManagedGame, logged: number, remaining: number | null): ManagedGame {
  if (remaining == null || remaining > 0) {
    return {
      ...game,
      hourLimit: remaining,
      limitFromHours: remaining == null ? undefined : logged,
      // A game that was stopped by its limit continues once there is something left to run
      enabled: game.enabled || game.limitReached,
      limitReached: false,
      limitReachedAt: undefined,
    };
  }
  const limit = game.hourLimit ?? 0;
  return {
    ...game,
    hourLimit: limit,
    limitFromHours: logged - (limit - remaining),
    enabled: false,
    limitReached: true,
    limitReachedAt: new Date().toISOString(),
  };
}

/** At most two decimals, without trailing zeros: 7.5, 12, 0.25 */
export function formatPlanHours(hours: number): string {
  return String(Math.round(hours * 100) / 100);
}

/** Progress for the game tiles, the ring and the timeline. */
export function getHourProgress(game: ManagedGame, loggedSeconds: number) {
  const { current, target, remaining, used } = getHourPlan(game, loggedSeconds);
  const done = current ?? (remaining == null ? loggedSeconds / 3600 : used);
  const goal = target ?? game.hourLimit;
  return {
    doneText: formatHoursShort(done * 3600),
    goalText: goal == null ? null : `${formatPlanHours(goal)}h`,
    pct: goal == null ? null : goal <= 0 ? 100 : Math.max(0, Math.min(100, (done / goal) * 100)),
    leftText: remaining == null ? null : formatHoursShort(Math.max(0, remaining) * 3600),
  };
}
