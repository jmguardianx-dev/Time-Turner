export type ThemeMode = 'dark' | 'light';
export type ViewMode = 'simple' | 'technical';
export type PageId = 'now' | 'games' | 'rules' | 'account' | 'about';

export type GameStatus =
  | 'running'
  | 'farming'
  | 'queued'
  | 'paused'
  | 'limit_reached'
  | 'idle';

export type BotInputType =
  | 0 // None
  | 1 // Login
  | 2 // Password
  | 3 // SteamGuard
  | 4 // SteamParentalCode
  | 5 // TwoFactorAuthentication
  | 6 // Cryptkey
  | 7 // DeviceConfirmation
  | 8; // QrCodeLogin

export interface ManagedGame {
  appId: number;
  name: string;
  headerImage: string;
  enabled: boolean;
  /** Sharper artwork for tiles; empty if Steam has none */
  artImage?: string;
  /** Wide artwork for the large banner */
  heroImage?: string;
  /** Hours to run, counted from limitFromHours. null = unlimited. */
  hourLimit: number | null;
  /** Logged hours at the moment the limit was set. undefined = 0 */
  limitFromHours?: number;
  /** Hours on Steam that Time Turner did not log. undefined = the user has not entered their current hours */
  startHours?: number;
  limitReached: boolean;
  limitReachedAt?: string;
  /** Whether the connected Steam account owns it. undefined = not checked yet. */
  owned?: boolean;
}

export interface GameHourStats {
  appId: number;
  name: string;
  headerImage: string;
  /** Seconds logged in the current Time Turner run */
  sessionSeconds: number;
  /** Map of YYYY-MM-DD -> seconds logged on that day */
  dailySeconds: Record<string, number>;
  /** All-time seconds logged by Time Turner */
  totalSeconds: number;
  lastRunAt?: string;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
}

export interface ScheduleRules {
  enabled: boolean;
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  days: number[];
  /** HH:MM 24-hour local time */
  startTime: string;
  /** HH:MM 24-hour local time */
  endTime: string;
  /** Optional cap on total hours across all games per day */
  dailyGlobalLimitHours: number | null;
}

export interface SafetyRules {
  farmingPausedByDefault: boolean;
  skipRefundableGames: boolean;
  skipUnplayedGames: boolean;
  autoUnpackBoosterPacks: boolean;
  offlineFarming: boolean;
  shutdownOnFarmingFinished: boolean;
}

export interface TradingRules {
  acceptGifts: boolean;
  acceptDonations: boolean;
  steamTradeMatcher: boolean;
  dontAcceptBotTrades: boolean;
  matchActively: boolean;
  rejectInvalidTrades: boolean;
  rejectInvalidFriendInvites: boolean;
  rejectInvalidGroupInvites: boolean;
}

export interface ErrorRules {
  autoRestartOnCrash: boolean;
  notifyOnError: boolean;
  notifyOnLimitHit: boolean;
  notifyOnScheduleChange: boolean;
  notifyOnSteamGuard: boolean;
  pauseOnRepeatedErrors: boolean;
}

export interface ActionLimitRules {
  farmingDelayMinutes: number;
  maxFarmingHoursPerRun: number;
  loginLimiterSeconds: number;
  webLimiterMs: number;
  tradeCheckMinutes: number;
  giftsLimiterSeconds: number;
}

export interface AccountSetupConfig {
  asfFolder: string;
  botName: string;
  ipcPort: number;
  ipcPassword: string;
  steamLogin: string;
  steamPassword: string;
  steamOwnerId: string;
  rememberLogin: boolean;
  onlineStatus: 0 | 1 | 2 | 3 | 4 | 7; // Steam EPersonaState: 0 Offline, 1 Online, 2 Busy, 3 Away, 4 Snooze, 7 Invisible
  customGameWhileIdle: string;
  updateChannel: 0 | 1 | 2; // 0 None, 1 Stable, 2 PreRelease
}

/** The Steam account Time Turner last signed in to. */
export interface LinkedAccount {
  steamId: string;
  nickname: string;
  avatarHash: string;
  lastConnectedAt: string;
}

/** What Time Turner last saw in the ArchiSteamFarm config folder, to notice edits made outside the app. */
export interface ConfigSync {
  /** "<folder>|<file>" -> fingerprint of the file content */
  files: Record<string, string>;
  /** Game IDs listed in the account file the last time it was read or written */
  gameIds: number[];
}

export interface AppSettings {
  theme: ThemeMode;
  viewMode: ViewMode;
  onboardingCompleted: boolean;
  /** Version of the setup guide this file was saved with; older files see the guide once more. */
  guideVersion: number;
  linkedAccount: LinkedAccount | null;
  configSync: ConfigSync;
  stopAllOnAnyLimit: boolean;
  runCardsAndGamesTogether: boolean;
  mode: 'both' | 'chosen' | 'cards';
  /** Collecting trading cards is the user's own choice since 2.2; before, it was on without asking. */
  cardsAreOptIn: boolean;
  account: AccountSetupConfig;
  schedule: ScheduleRules;
  safety: SafetyRules;
  trading: TradingRules;
  errors: ErrorRules;
  limits: ActionLimitRules;
  games: ManagedGame[];
  /** Preserved raw fields from imported JSON so nothing is accidentally lost */
  extraGlobalJson: Record<string, unknown>;
  extraBotJson: Record<string, unknown>;
}

export interface HoursStore {
  games: Record<string, GameHourStats>;
  events: ActivityEvent[];
  lastResetDate: string;
}

export interface AsfFolderInfo {
  folder: string;
  exePath: string;
  installed: boolean;
  configDir: string;
  globalConfigExists: boolean;
  botConfigs: string[];
  processRunning: boolean;
}

export interface AsfCardGame {
  AppID: number;
  GameName: string;
  CardsRemaining: number;
  HoursPlayed: number;
}

export interface AsfBotSnapshot {
  BotName: string;
  IsConnectedAndLoggedOn: boolean;
  KeepRunning: boolean;
  Nickname?: string | null;
  AvatarHash?: string | null;
  /** 64-bit Steam ID as text (ArchiSteamFarm names the field exactly like this) */
  s_SteamID?: string;
  /** false while the account is playing on another device */
  IsPlayingPossible?: boolean;
  HasMobileAuthenticator?: boolean;
  RequiredInput: BotInputType;
  QrChallengeURL?: string | null;
  CardsFarmer?: {
    NowFarming: boolean;
    Paused: boolean;
    CurrentGamesFarming: AsfCardGame[];
    GamesToFarm: AsfCardGame[];
    TimeRemaining?: string;
  };
  BotConfig?: Record<string, unknown>;
}

export interface AsfOverviewSnapshot {
  Version?: string;
  MemoryUsage?: number;
  ProcessStartTime?: string;
  GlobalConfig?: Record<string, unknown>;
}

export interface SteamSearchItem {
  appId: number;
  name: string;
  tinyImage: string;
  headerImage: string;
  artImage?: string;
  heroImage?: string;
}
