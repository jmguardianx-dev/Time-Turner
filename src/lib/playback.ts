import { AppSettings, AsfCardGame, HoursStore } from '../types';
import { MAX_SIMULTANEOUS_GAMES, evaluateSchedule, formatHoursShort, todayKey } from './defaults';

export interface RunGate {
  allowed: boolean;
  reason: string;
}

/** Schedule and daily cap combined: may anything run right now? */
export function evaluateRunGate(settings: AppSettings, hours: HoursStore, now = new Date()): RunGate {
  const sched = evaluateSchedule(settings.schedule, now);
  if (!sched.allowed) return sched;
  const cap = settings.schedule.dailyGlobalLimitHours;
  if (cap != null && cap > 0) {
    const today = todayKey(now);
    const used = Object.values(hours.games).reduce((sum, g) => sum + (g.dailySeconds?.[today] || 0), 0);
    if (used >= cap * 3600) {
      return {
        allowed: false,
        reason: `Reached your daily cap of ${formatHoursShort(cap * 3600)}. Games continue tomorrow.`,
      };
    }
  }
  return sched;
}

export function activeGameIds(settings: AppSettings): number[] {
  if (settings.mode === 'cards') return [];
  return settings.games
    .filter((g) => g.enabled && !g.limitReached)
    .map((g) => g.appId)
    .slice(0, MAX_SIMULTANEOUS_GAMES);
}

/** Chosen games first, then card games, within Steam's limit of 32 at once. */
export function combineWithCards(ids: number[], cards: AsfCardGame[]): number[] {
  return Array.from(new Set([...ids, ...cards.map((c) => c.AppID).filter((id) => id > 0)])).slice(
    0,
    MAX_SIMULTANEOUS_GAMES
  );
}

/** What should be running, as text. When it changes, new instructions go to ArchiSteamFarm. */
export function playbackKey(settings: AppSettings, paused: boolean): string {
  if (paused) return 'paused';
  const ids = activeGameIds(settings).join(',');
  if (settings.mode === 'cards') return 'cards';
  if (settings.mode === 'chosen') return `chosen:${ids}`;
  return `${settings.runCardsAndGamesTogether ? 'together' : 'cards-first'}:${ids}`;
}

export interface OwnedGame {
  appId: number;
  owned: boolean | undefined;
  name: string;
}

/** Reads the reply of ArchiSteamFarm's `owns` command, one game per line. */
export function parseOwnsReply(text: string): OwnedGame[] {
  const out: OwnedGame[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/app\/(\d+)(?:\s*\|\s*(.+))?\s*$/);
    if (!m) continue;
    const appId = Number(m[1]);
    const name = m[2]?.trim() && m[2].trim() !== m[1] ? m[2].trim() : '';
    const owned = name || /owned already/i.test(line) ? true : /not owned/i.test(line) ? false : undefined;
    out.push({ appId, owned, name });
  }
  return out;
}
