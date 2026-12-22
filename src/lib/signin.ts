import { AsfBotSnapshot } from '../types';

export type SignInPhase =
  | 'stopped' // engine is not running
  | 'starting' // engine is loading
  | 'connecting' // talking to Steam, nothing to do for the user
  | 'qr' // QR code ready to scan
  | 'phone' // waiting for approval in the Steam phone app
  | 'input' // Steam wants a code, PIN, name or password
  | 'failed' // gave up; needs a retry
  | 'connected';

export interface SignInState {
  phase: SignInPhase;
  /** ArchiSteamFarm input type when phase is 'input' */
  inputType: number;
  qrUrl: string;
  /** Plain-English detail, if there is one worth showing */
  message: string;
}

export interface InputPrompt {
  heading: string;
  hint: string;
  placeholder: string;
  secret?: boolean;
  /** Turns what was typed into what Steam expects, or null while it is incomplete */
  clean: (value: string) => string | null;
}

const nonEmpty = (v: string) => (v.trim() ? v.trim() : null);
const steamCode = (v: string) => {
  const code = v.replace(/\s/g, '').toUpperCase();
  return /^[A-Z0-9]{5}$/.test(code) ? code : null;
};

export const INPUT_PROMPTS: Record<number, InputPrompt> = {
  1: {
    heading: 'What is your Steam login name?',
    hint: 'The name you type to sign in to Steam — not your profile nickname or email address.',
    placeholder: 'Steam login name',
    clean: nonEmpty,
  },
  2: {
    heading: 'Enter your Steam password',
    hint: 'It goes straight to ArchiSteamFarm on this PC.',
    placeholder: 'Steam password',
    secret: true,
    clean: (v) => v || null,
  },
  3: {
    heading: 'Check your email for a code',
    hint: 'Enter the 5-character code Steam just emailed you.',
    placeholder: '5-character code',
    clean: steamCode,
  },
  4: {
    heading: 'Enter your Family View PIN',
    hint: 'The 4-digit PIN that unlocks your Steam account.',
    placeholder: '4-digit PIN',
    secret: true,
    clean: (v) => (/^\d{4}$/.test(v.trim()) ? v.trim() : null),
  },
  5: {
    heading: 'Enter your Steam Guard code',
    hint: 'Open the Steam app on your phone, tap Steam Guard, and enter the 5-character code shown.',
    placeholder: 'e.g. A7K9P',
    clean: steamCode,
  },
  6: {
    heading: 'Enter your encryption key',
    hint: 'The key you set in ArchiSteamFarm to protect your saved password.',
    placeholder: 'Encryption key',
    secret: true,
    clean: (v) => v || null,
  },
};

/** ArchiSteamFarm log lines start with local time: "2026-12-22 17:31:31|..." */
export function linesSince(lines: string[], since: Date | null): string[] {
  if (!since) return lines;
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${since.getFullYear()}-${p(since.getMonth() + 1)}-${p(since.getDate())} ${p(since.getHours())}:${p(since.getMinutes())}:${p(since.getSeconds())}`;
  return lines.filter((l) => !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/.test(l) || l.slice(0, 19) >= stamp);
}

const LOG_REASONS: Array<[RegExp, string]> = [
  [/does not match configured Steam login/i, 'The Steam account that scanned the code is not the one in your settings file. Sign in again to switch to the new account.'],
  [/InvalidPassword|InvalidLoginAuthCode/i, 'Steam did not accept the login name or password. Check that you used your login name, not your nickname or email.'],
  [/TwoFactorCodeMismatch/i, 'That Steam Guard code was not accepted. Codes change every 30 seconds, so try the newest one.'],
  [/Rate ?limit ?exceeded|AccountLoginDeniedThrottle/i, 'Steam is limiting sign-in attempts from your connection right now. Wait about 30 minutes before trying again.'],
  [/crashed too many times/i, 'ArchiSteamFarm stopped itself after several failed starts. Press Try again to start it fresh.'],
  [/address already in use|Failed to bind/i, 'Another program is already using the connection port. Close any other ArchiSteamFarm window and try again.'],
  [/SingleInstance|already running/i, 'ArchiSteamFarm is already open in another window. Close it and try again.'],
  [/headless/i, 'Your ASF.json hides sign-in questions (Headless mode). Sign in again from the setup guide to fix this.'],
  [/ServiceUnavailable|TryAnotherCM|NoConnection|Unable to connect to Steam/i, 'Steam is not answering right now. This usually clears up by itself.'],
];

/** The most recent log line we can explain in plain English. */
export function explainLogs(lines: string[]): string {
  for (let i = lines.length - 1; i >= 0; i--) {
    const hit = LOG_REASONS.find(([re]) => re.test(lines[i]));
    if (hit) return hit[1];
  }
  return '';
}

/** Turns everything we know into the one thing the user should see. Used by every screen. */
export function deriveSignIn(input: {
  connected: boolean;
  engineRunning: boolean;
  engineError: string;
  bot: AsfBotSnapshot | null;
  /** Approval on the phone was requested and has not been answered yet */
  waitingForPhone: boolean;
  logs: string[];
}): SignInState {
  const { connected, engineRunning, engineError, bot, waitingForPhone, logs } = input;
  const state = (phase: SignInPhase, message = '', inputType = 0, qrUrl = ''): SignInState => ({
    phase,
    message,
    inputType,
    qrUrl,
  });

  if (engineError) return state('failed', engineError);
  if (!connected) {
    return engineRunning ? state('starting') : state('stopped');
  }
  if (!bot) {
    return state('failed', 'ArchiSteamFarm is running but has no Steam account set up yet.');
  }

  const required = bot.RequiredInput;
  if (bot.IsConnectedAndLoggedOn && required === 0) return state('connected');

  const qrUrl = typeof bot.QrChallengeURL === 'string' ? bot.QrChallengeURL.trim() : '';
  if (qrUrl) return state('qr', '', 0, qrUrl);
  if (INPUT_PROMPTS[required]) return state('input', explainLogs(logs), required);
  if (!bot.KeepRunning) {
    return state('failed', explainLogs(logs) || 'Sign-in stopped before it finished.');
  }
  if (required === 7 || waitingForPhone) return state('phone');
  return state('connecting', explainLogs(logs));
}

export function avatarUrl(hash?: string | null): string {
  return hash && /^[0-9a-f]{40}$/i.test(hash) && !/^0+$/.test(hash)
    ? `https://avatars.steamstatic.com/${hash}_medium.jpg`
    : '';
}
