import { getHourPlan } from './hourPlan';
import {
  ActivityEvent,
  AppSettings,
  AsfBotSnapshot,
  HoursStore,
  ManagedGame,
} from '../types';

export const MAX_SIMULTANEOUS_GAMES = 32;

/** Raise this when the setup guide changes enough that everyone should see it once. */
export const GUIDE_VERSION = 2;

export function placeholderGameName(appId: number): string {
  return `Steam Game #${appId}`;
}

/** True while only the game's number is known, not its real name. */
export function hasPlaceholderName(game: { appId: number; name: string }): boolean {
  return !game.name || game.name === placeholderGameName(game.appId);
}

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function steamHeaderUrl(appId: number): string {
  return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;
}

export function createDefaultSettings(): AppSettings {
  return {
    theme: 'dark',
    viewMode: 'simple',
    onboardingCompleted: false,
    guideVersion: GUIDE_VERSION,
    linkedAccount: null,
    configSync: { files: {}, gameIds: [] },
    stopAllOnAnyLimit: false,
    runCardsAndGamesTogether: false,
    mode: 'chosen',
    cardsAreOptIn: true,
    account: {
      asfFolder: '',
      botName: 'MainAccount',
      ipcPort: 1242,
      ipcPassword: '',
      steamLogin: '',
      steamPassword: '',
      steamOwnerId: '',
      rememberLogin: true,
      onlineStatus: 1,
      customGameWhileIdle: '',
      updateChannel: 1,
    },
    schedule: {
      enabled: false,
      days: [0, 1, 2, 3, 4, 5, 6],
      startTime: '00:00',
      endTime: '23:59',
      dailyGlobalLimitHours: null,
    },
    safety: {
      farmingPausedByDefault: false,
      skipRefundableGames: true,
      skipUnplayedGames: false,
      autoUnpackBoosterPacks: false,
      offlineFarming: false,
      shutdownOnFarmingFinished: false,
    },
    trading: {
      acceptGifts: false,
      acceptDonations: false,
      steamTradeMatcher: false,
      dontAcceptBotTrades: true,
      matchActively: false,
      rejectInvalidTrades: true,
      rejectInvalidFriendInvites: false,
      rejectInvalidGroupInvites: false,
    },
    errors: {
      autoRestartOnCrash: true,
      notifyOnError: true,
      notifyOnLimitHit: true,
      notifyOnScheduleChange: true,
      notifyOnSteamGuard: true,
      pauseOnRepeatedErrors: false,
    },
    limits: {
      farmingDelayMinutes: 15,
      maxFarmingHoursPerRun: 8,
      loginLimiterSeconds: 10,
      webLimiterMs: 300,
      tradeCheckMinutes: 60,
      giftsLimiterSeconds: 1,
    },
    games: [],
    extraGlobalJson: {},
    extraBotJson: {},
  };
}

export function createEmptyHoursStore(): HoursStore {
  return {
    games: {},
    events: [],
    lastResetDate: todayKey(),
  };
}

/** Formats seconds cleanly as H:MM:SS (for ticking timers) */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Formats seconds in friendly prose, e.g. "2h 15m" or "18m" */
export function formatHoursShort(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe === 0) return '0m';
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h === 0) {
    return m === 0 ? '<1m' : `${m}m`;
  }
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatDecimalHours(totalSeconds: number): string {
  return (Math.max(0, totalSeconds) / 3600).toFixed(2);
}

/** Keeps option bits Time Turner has no switch for, so saving never turns them off. */
function keepUnknownBits(raw: unknown, known: number): number {
  return typeof raw === 'number' && Number.isInteger(raw) ? raw & ~known : 0;
}

/** Bitmask builders matching ArchiSteamFarm 7.x source exactly */
export function buildFarmingPreferencesFlag(settings: AppSettings): number {
  let flag = keepUnknownBits(settings.extraBotJson.FarmingPreferences, 1 | 2 | 16 | 32 | 256);
  if (settings.safety.farmingPausedByDefault) flag |= 1;
  if (settings.safety.shutdownOnFarmingFinished) flag |= 2;
  if (settings.safety.skipRefundableGames) flag |= 16;
  if (settings.safety.skipUnplayedGames) flag |= 32;
  if (settings.safety.autoUnpackBoosterPacks) flag |= 256;
  return flag;
}

export function buildTradingPreferencesFlag(settings: AppSettings): number {
  let flag = keepUnknownBits(settings.extraBotJson.TradingPreferences, 1 | 2 | 8 | 16);
  if (settings.trading.acceptDonations) flag |= 1;
  if (settings.trading.steamTradeMatcher) flag |= 2;
  if (settings.trading.dontAcceptBotTrades) flag |= 8;
  if (settings.trading.matchActively) flag |= 16;
  return flag;
}

export function buildBotBehaviourFlag(settings: AppSettings): number {
  let flag = keepUnknownBits(settings.extraBotJson.BotBehaviour, 1 | 2 | 4);
  if (settings.trading.rejectInvalidFriendInvites) flag |= 1;
  if (settings.trading.rejectInvalidTrades) flag |= 2;
  if (settings.trading.rejectInvalidGroupInvites) flag |= 4;
  return flag;
}

/** Generates ASF.json from friendly Time Turner settings */
export function buildGlobalConfigObject(settings: AppSettings): Record<string, unknown> {
  const base: Record<string, unknown> = {
    ...settings.extraGlobalJson,
    AutoRestart: settings.errors.autoRestartOnCrash,
    FarmingDelay: clampInt(settings.limits.farmingDelayMinutes, 1, 255),
    GiftsLimiterDelay: clampInt(settings.limits.giftsLimiterSeconds, 0, 255),
    Headless: false,
    IPC: true,
    LoginLimiterDelay: clampInt(settings.limits.loginLimiterSeconds, 0, 255),
    MaxFarmingTime: clampInt(settings.limits.maxFarmingHoursPerRun, 1, 255),
    UpdateChannel: settings.account.updateChannel,
    WebLimiterDelay: clampInt(settings.limits.webLimiterMs, 0, 65535),
  };

  if (settings.account.ipcPassword.trim()) {
    base.IPCPassword = settings.account.ipcPassword.trim();
  }

  // Steam IDs are too large for a JavaScript number, so use ArchiSteamFarm's text version of the field.
  const owner = settings.account.steamOwnerId.trim();
  delete base.SteamOwnerID;
  delete base.s_SteamOwnerID;
  if (/^\d{10,20}$/.test(owner)) {
    base.s_SteamOwnerID = owner;
  }

  return base;
}

/** Generates <BotName>.json from friendly Time Turner settings */
export function buildBotConfigObject(settings: AppSettings): Record<string, unknown> {
  const activeGameIds =
    settings.mode === 'cards'
      ? []
      : settings.games
          .filter((g) => g.enabled && !g.limitReached)
          .slice(0, MAX_SIMULTANEOUS_GAMES)
          .map((g) => g.appId);

  const onlineStatus = settings.safety.offlineFarming ? 0 : settings.account.onlineStatus;

  const base: Record<string, unknown> = {
    ...settings.extraBotJson,
    AcceptGifts: settings.trading.acceptGifts,
    BotBehaviour: buildBotBehaviourFlag(settings),
    Enabled: true,
    FarmingPreferences: buildFarmingPreferencesFlag(settings),
    GamesPlayedWhileIdle: activeGameIds,
    OnlineStatus: onlineStatus,
    TradeCheckPeriod: clampInt(settings.limits.tradeCheckMinutes, 0, 255),
    TradingPreferences: buildTradingPreferencesFlag(settings),
    UseLoginKeys: settings.account.rememberLogin,
  };

  if (settings.account.steamLogin.trim()) {
    base.SteamLogin = settings.account.steamLogin.trim();
  }
  if (settings.account.steamPassword) {
    base.SteamPassword = settings.account.steamPassword;
  }
  if (settings.account.customGameWhileIdle.trim()) {
    base.CustomGamePlayedWhileIdle = settings.account.customGameWhileIdle.trim();
  } else {
    delete base.CustomGamePlayedWhileIdle;
  }

  return base;
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

/** Game numbers listed in an account file, without duplicates. */
export function readGameIds(raw: Record<string, unknown>): number[] {
  if (!Array.isArray(raw.GamesPlayedWhileIdle)) return [];
  const ids = raw.GamesPlayedWhileIdle.map(Number).filter((id) => Number.isInteger(id) && id > 0);
  return Array.from(new Set(ids));
}

/** Safely parses an imported ASF.json into Time Turner fields */
export function applyImportedGlobalJson(
  current: AppSettings,
  raw: Record<string, unknown>
): AppSettings {
  const next = structuredClone(current);
  const handled = new Set([
    'AutoRestart',
    'FarmingDelay',
    'GiftsLimiterDelay',
    'LoginLimiterDelay',
    'MaxFarmingTime',
    'WebLimiterDelay',
    'SteamOwnerID',
    's_SteamOwnerID',
    'IPCPassword',
    'UpdateChannel',
  ]);

  if (typeof raw.AutoRestart === 'boolean') next.errors.autoRestartOnCrash = raw.AutoRestart;
  if (typeof raw.FarmingDelay === 'number') next.limits.farmingDelayMinutes = raw.FarmingDelay;
  if (typeof raw.GiftsLimiterDelay === 'number') next.limits.giftsLimiterSeconds = raw.GiftsLimiterDelay;
  if (typeof raw.LoginLimiterDelay === 'number') next.limits.loginLimiterSeconds = raw.LoginLimiterDelay;
  if (typeof raw.MaxFarmingTime === 'number') next.limits.maxFarmingHoursPerRun = raw.MaxFarmingTime;
  if (typeof raw.WebLimiterDelay === 'number') next.limits.webLimiterMs = raw.WebLimiterDelay;
  const rawOwner = raw.s_SteamOwnerID ?? raw.SteamOwnerID;
  if (typeof rawOwner === 'number' || typeof rawOwner === 'string') {
    const str = String(rawOwner);
    next.account.steamOwnerId = str === '0' ? '' : str;
  }
  if (typeof raw.IPCPassword === 'string') next.account.ipcPassword = raw.IPCPassword;
  if (raw.UpdateChannel === 0 || raw.UpdateChannel === 1 || raw.UpdateChannel === 2) {
    next.account.updateChannel = raw.UpdateChannel;
  }

  const extras: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!handled.has(k)) extras[k] = v;
  }
  next.extraGlobalJson = extras;
  return next;
}

/** Safely parses an imported <Bot>.json into Time Turner fields */
export function applyImportedBotJson(
  current: AppSettings,
  raw: Record<string, unknown>,
  inferredBotName?: string,
  /** Games this file listed last time. When given, games added in the app are kept. */
  previousFileGameIds?: number[]
): AppSettings {
  const next = structuredClone(current);
  if (inferredBotName && inferredBotName.trim()) {
    next.account.botName = inferredBotName.trim();
  }

  const handled = new Set([
    'AcceptGifts',
    'GamesPlayedWhileIdle',
    'OnlineStatus',
    'TradeCheckPeriod',
    'UseLoginKeys',
    'SteamLogin',
    'SteamPassword',
    'CustomGamePlayedWhileIdle',
    'Enabled',
  ]);

  if (typeof raw.SteamLogin === 'string') next.account.steamLogin = raw.SteamLogin;
  if (typeof raw.SteamPassword === 'string') next.account.steamPassword = raw.SteamPassword;
  if (typeof raw.UseLoginKeys === 'boolean') next.account.rememberLogin = raw.UseLoginKeys;
  if (typeof raw.AcceptGifts === 'boolean') next.trading.acceptGifts = raw.AcceptGifts;
  if (typeof raw.TradeCheckPeriod === 'number') next.limits.tradeCheckMinutes = raw.TradeCheckPeriod;
  if (typeof raw.CustomGamePlayedWhileIdle === 'string') {
    next.account.customGameWhileIdle = raw.CustomGamePlayedWhileIdle;
  }
  if (typeof raw.OnlineStatus === 'number') {
    const allowed = [0, 1, 2, 3, 4, 7];
    if (allowed.includes(raw.OnlineStatus)) {
      next.account.onlineStatus = raw.OnlineStatus as 0 | 1 | 2 | 3 | 4 | 7;
      next.safety.offlineFarming = raw.OnlineStatus === 0;
    }
  }

  if (typeof raw.FarmingPreferences === 'number') {
    const f = raw.FarmingPreferences;
    next.safety.farmingPausedByDefault = Boolean(f & 1);
    next.safety.shutdownOnFarmingFinished = Boolean(f & 2);
    next.safety.skipRefundableGames = Boolean(f & 16);
    next.safety.skipUnplayedGames = Boolean(f & 32);
    next.safety.autoUnpackBoosterPacks = Boolean(f & 256);
  }

  if (typeof raw.TradingPreferences === 'number') {
    const t = raw.TradingPreferences;
    next.trading.acceptDonations = Boolean(t & 1);
    next.trading.steamTradeMatcher = Boolean(t & 2);
    next.trading.dontAcceptBotTrades = Boolean(t & 8);
    next.trading.matchActively = Boolean(t & 16);
  }

  if (typeof raw.BotBehaviour === 'number') {
    const b = raw.BotBehaviour;
    next.trading.rejectInvalidFriendInvites = Boolean(b & 1);
    next.trading.rejectInvalidTrades = Boolean(b & 2);
    next.trading.rejectInvalidGroupInvites = Boolean(b & 4);
  }

  if (Array.isArray(raw.GamesPlayedWhileIdle)) {
    const existingMap = new Map(next.games.map((g) => [g.appId, g]));
    const importedIds = readGameIds(raw);
    const merged: ManagedGame[] = importedIds.map((appId) => {
      const prev = existingMap.get(appId);
      if (prev) return prev;
      return {
        appId,
        name: placeholderGameName(appId),
        headerImage: steamHeaderUrl(appId),
        enabled: true,
        hourLimit: null,
        limitReached: false,
      };
    });
    if (previousFileGameIds) {
      const inFile = new Set(importedIds);
      const before = new Set(previousFileGameIds);
      const kept = next.games.filter((g) => inFile.has(g.appId) || !before.has(g.appId));
      const keptIds = new Set(kept.map((g) => g.appId));
      next.games = [
        ...kept,
        ...merged.filter((g) => !keptIds.has(g.appId) && !before.has(g.appId)),
      ];
    } else {
      next.games = merged;
    }
    if (merged.length > 0 && next.mode === 'cards') {
      next.mode = 'both';
    }
  }

  const extras: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!handled.has(k)) extras[k] = v;
  }
  next.extraBotJson = extras;
  return next;
}

/** Evaluates whether the schedule currently allows running */
export function evaluateSchedule(
  schedule: AppSettings['schedule'],
  now = new Date()
): { allowed: boolean; reason: string } {
  if (!schedule.enabled) {
    return { allowed: true, reason: 'Schedule is off, so games run whenever you start them.' };
  }
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const currentDay = now.getDay();
  if (!schedule.days.includes(currentDay)) {
    return {
      allowed: false,
      reason: `Paused today (${dayNames[currentDay]}) by your weekly schedule.`,
    };
  }

  const parseMinutes = (hhmm: string) => {
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr) || 0;
    const m = Number(mStr) || 0;
    return h * 60 + m;
  };

  const cur = now.getHours() * 60 + now.getMinutes();
  const start = parseMinutes(schedule.startTime);
  const end = parseMinutes(schedule.endTime);

  const inWindow =
    start === end
      ? true
      : start < end
        ? cur >= start && cur < end
        : cur >= start || cur < end; // Overnight window e.g. 23:00 → 07:00

  if (!inWindow) {
    return {
      allowed: false,
      reason: `Outside your active hours (${formatTime12h(schedule.startTime)} to ${formatTime12h(schedule.endTime)}).`,
    };
  }

  return {
    allowed: true,
    reason: `Inside active hours (${formatTime12h(schedule.startTime)} to ${formatTime12h(schedule.endTime)}).`,
  };
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function buildHoursCsv(settings: AppSettings, hours: HoursStore): string {
  const today = todayKey();
  const headers = [
    'Game Name',
    'Steam App ID',
    'This Session (Hours)',
    'Today (Hours)',
    'All-Time (Hours)',
    'Current on Steam (Hours)',
    'Target (Hours)',
    'Left to Run (Hours)',
    'Status',
    'Last Run',
  ];

  const allIds = new Set<number>();
  for (const g of settings.games) allIds.add(g.appId);
  for (const stat of Object.values(hours.games)) allIds.add(stat.appId);

  const rows = Array.from(allIds).map((appId) => {
    const managed = settings.games.find((g) => g.appId === appId);
    const stat = hours.games[String(appId)];
    const name = managed?.name || stat?.name || `Steam Game #${appId}`;
    const session = formatDecimalHours(stat?.sessionSeconds || 0);
    const todayH = formatDecimalHours(stat?.dailySeconds?.[today] || 0);
    const total = formatDecimalHours(stat?.totalSeconds || 0);
    const plan = managed ? getHourPlan(managed, stat?.totalSeconds || 0) : null;
    const planHours = (value: number | null | undefined) => (value == null ? '' : Math.max(0, value).toFixed(2));
    const status = managed?.limitReached
      ? 'Limit reached'
      : managed?.enabled
        ? 'Active'
        : 'Stopped';
    const lastRun = stat?.lastRunAt ? new Date(stat.lastRunAt).toLocaleString() : 'Never';
    return [name, String(appId), session, todayH, total, planHours(plan?.current), planHours(plan?.target), planHours(plan?.remaining), status, lastRun]
      .map(escapeCsv)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
}

function escapeCsv(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function makeEvent(
  level: ActivityEvent['level'],
  message: string
): ActivityEvent {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    level,
    message,
  };
}

/** Optional sample data used ONLY when user clicks "Try sample preview" while offline */
export function buildSamplePreviewData(): {
  games: ManagedGame[];
  hours: HoursStore;
  bot: AsfBotSnapshot;
  logs: string[];
} {
  const today = todayKey();
  const games: ManagedGame[] = [
    {
      appId: 413150,
      name: 'Stardew Valley',
      headerImage: steamHeaderUrl(413150),
      artImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/413150/capsule_616x353.jpg',
      heroImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/413150/library_hero.jpg',
      enabled: true,
      hourLimit: 12,
      startHours: 40,
      limitReached: false,
    },
    {
      appId: 367520,
      name: 'Hollow Knight',
      headerImage: steamHeaderUrl(367520),
      artImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/367520/f30cc19e25cce7e46cd7dfe89f3ee7852e634232/capsule_616x353.jpg',
      heroImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/367520/0daf3933d392d7bb7c5a890917e20c917fcc458e/library_hero.jpg',
      enabled: true,
      hourLimit: 8,
      limitReached: false,
    },
    {
      appId: 1145360,
      name: 'Hades',
      headerImage: steamHeaderUrl(1145360),
      artImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1145360/capsule_616x353.jpg',
      heroImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1145360/library_hero.jpg',
      enabled: true,
      hourLimit: 10,
      limitReached: false,
    },
    {
      appId: 620,
      name: 'Portal 2',
      headerImage: steamHeaderUrl(620),
      artImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/620/02b755eb0cf5f41c1838a99c9a353ebce32a88cd/capsule_616x353.jpg',
      heroImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/620/a58588d857b8683f8065e55f97ab82ad8a945c51/library_hero.jpg',
      enabled: false,
      hourLimit: 4,
      limitReached: true,
      limitReachedAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
    },
  ];

  const hours: HoursStore = {
    lastResetDate: today,
    games: {
      '413150': {
        appId: 413150,
        name: 'Stardew Valley',
        headerImage: steamHeaderUrl(413150),
        sessionSeconds: 4920,
        dailySeconds: { [today]: 11520 },
        totalSeconds: 30600,
        lastRunAt: new Date().toISOString(),
      },
      '367520': {
        appId: 367520,
        name: 'Hollow Knight',
        headerImage: steamHeaderUrl(367520),
        sessionSeconds: 4920,
        dailySeconds: { [today]: 8100 },
        totalSeconds: 22800,
        lastRunAt: new Date().toISOString(),
      },
      '1145360': {
        appId: 1145360,
        name: 'Hades',
        headerImage: steamHeaderUrl(1145360),
        sessionSeconds: 3180,
        dailySeconds: { [today]: 6480 },
        totalSeconds: 18540,
        lastRunAt: new Date().toISOString(),
      },
      '620': {
        appId: 620,
        name: 'Portal 2',
        headerImage: steamHeaderUrl(620),
        sessionSeconds: 0,
        dailySeconds: { [today]: 7200 },
        totalSeconds: 14400,
        lastRunAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
      },
    },
    events: [
      makeEvent('success', 'Running 3 chosen games (Stardew Valley, Hollow Knight, Hades).'),
      makeEvent('warn', 'Portal 2 reached its 4-hour limit and stopped. Other games keep running.'),
      makeEvent('info', 'Connected to Steam account via saved login.'),
    ],
  };

  const bot: AsfBotSnapshot = {
    BotName: 'MainAccount',
    IsConnectedAndLoggedOn: true,
    KeepRunning: true,
    Nickname: 'Sample Player',
    s_SteamID: '76561198000000000',
    HasMobileAuthenticator: false,
    RequiredInput: 0,
    CardsFarmer: {
      NowFarming: true,
      Paused: false,
      CurrentGamesFarming: [
        { AppID: 105600, GameName: 'Terraria', CardsRemaining: 2, HoursPlayed: 1.8 },
      ],
      GamesToFarm: [
        { AppID: 105600, GameName: 'Terraria', CardsRemaining: 2, HoursPlayed: 1.8 },
        { AppID: 239140, GameName: 'Dying Light', CardsRemaining: 3, HoursPlayed: 0.4 },
      ],
      TimeRemaining: '02:30:00',
    },
  };

  const logs = [
    '2026-12-22 10:00:01|ArchiSteamFarm-7.0.0.12|INFO|ASF|InitCore() ArchiSteamFarm V7.0.0.12 starting...',
    '2026-12-22 10:00:02|ArchiSteamFarm-7.0.0.12|INFO|MainAccount|Start() Starting...',
    '2026-12-22 10:00:04|ArchiSteamFarm-7.0.0.12|INFO|MainAccount|OnLoggedOn() Successfully logged on!',
    '2026-12-22 10:00:06|ArchiSteamFarm-7.0.0.12|INFO|MainAccount|Idle() Now idling: 413150, 367520, 1145360',
    '2026-12-22 10:00:08|ArchiSteamFarm-7.0.0.12|INFO|MainAccount|StartFarming() Now farming: Terraria (105600)',
    '2026-12-22 11:18:22|ArchiSteamFarm-7.0.0.12|WARN|TimeTurner|Portal 2 (620) hit its 4h target limit, removed from active list.',
  ];

  return { games, hours, bot, logs };
}
