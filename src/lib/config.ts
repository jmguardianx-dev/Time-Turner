import { AppSettings, AsfFolderInfo } from '../types';
import {
  applyImportedBotJson,
  applyImportedGlobalJson,
  buildBotConfigObject,
  buildGlobalConfigObject,
  readGameIds,
  withoutCardFarming,
} from './defaults';
import { activeGameIds } from './playback';
import { detectAsf, readAsfConfigFile, resetBotSession, writeAsfConfigFile } from './bridge';

export type SignInMethod = 'phone' | 'password';
type JsonObject = Record<string, unknown>;

/**
 * Parses an ArchiSteamFarm settings file. 64-bit Steam IDs written as bare numbers would be rounded by
 * JSON.parse, so they are first turned into the text fields ArchiSteamFarm offers for this purpose.
 */
export function parseAsfJson(text: string): JsonObject {
  const safe = text
    .replace(/^\uFEFF/, '')
    .replace(/"(SteamOwnerID|SteamMasterClanID)"\s*:\s*"?(\d{16,20})"?/g, '"s_$1": "$2"');
  const parsed: unknown = JSON.parse(safe);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('The file does not contain ArchiSteamFarm settings.');
  }
  return parsed as JsonObject;
}

function fingerprint(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${text.length}:${h >>> 0}`;
}

const syncKey = (folder: string, file: string) => `${folder}|${file}`.toLowerCase();

function withSync(settings: AppSettings, folder: string, file: string, text: string, gameIds?: number[]): AppSettings {
  return {
    ...settings,
    configSync: {
      files: { ...settings.configSync.files, [syncKey(folder, file)]: fingerprint(text) },
      gameIds: gameIds ?? settings.configSync.gameIds,
    },
  };
}

export interface LoadedConfig {
  info: AsfFolderInfo;
  settings: AppSettings;
  /** Files whose content was taken over into the app just now */
  imported: string[];
  /** Files that exist but could not be understood, with the reason */
  problems: string[];
}

/** Picks the account file to use: the remembered one, otherwise the first one that is switched on. */
async function pickBot(folder: string, names: string[], remembered: string): Promise<string | null> {
  const match = names.find((n) => n.toLowerCase() === remembered.toLowerCase());
  if (match) return match;
  for (const name of names) {
    try {
      const raw = await readAsfConfigFile(folder, `${name}.json`);
      if (raw && parseAsfJson(raw).Enabled === true) return name;
    } catch {
      // Unreadable files are reported when they are actually chosen
    }
  }
  return names[0] ?? null;
}

/**
 * Reads the settings files already in the ArchiSteamFarm folder and takes them over as they are.
 * Never writes to them. Files that did not change since last time leave the app's own settings alone,
 * unless `force` is set.
 */
export async function loadConfigFolder(
  folder: string,
  base: AppSettings,
  force = false
): Promise<LoadedConfig> {
  const info = await detectAsf(folder);
  const imported: string[] = [];
  const problems: string[] = [];
  let next = base;

  const isNew = (file: string, text: string) =>
    force || base.configSync.files[syncKey(info.folder, file)] !== fingerprint(text);

  if (info.globalConfigExists) {
    try {
      const text = await readAsfConfigFile(folder, 'ASF.json');
      if (text && isNew('ASF.json', text)) {
        next = applyImportedGlobalJson(next, parseAsfJson(text));
        next = withSync(next, info.folder, 'ASF.json', text);
        imported.push('ASF.json');
      }
    } catch {
      problems.push('ASF.json could not be read. Check it for a missing comma or bracket.');
    }
  }

  const botName = await pickBot(folder, info.botConfigs, next.account.botName || '');
  if (botName) {
    const file = `${botName}.json`;
    try {
      const text = await readAsfConfigFile(folder, file);
      if (text && isNew(file, text)) {
        const raw = parseAsfJson(text);
        const sameAccount = base.configSync.files[syncKey(info.folder, file)] !== undefined;
        next = applyImportedBotJson(next, raw, botName, sameAccount ? base.configSync.gameIds : []);
        next = withSync(next, info.folder, file, text, readGameIds(raw));
        imported.push(file);
      } else if (text) {
        next = { ...next, account: { ...next.account, botName } };
      }
    } catch {
      problems.push(`${file} could not be read. Check it for a missing comma or bracket.`);
    }
  }

  return { info, settings: next, imported, problems };
}

const pretty = (obj: JsonObject) => JSON.stringify(obj, null, 2);

function sameContent(a: JsonObject, b: JsonObject): boolean {
  const norm = (o: JsonObject) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  return norm(a) === norm(b);
}

async function readParsed(folder: string, file: string): Promise<JsonObject | null> {
  const text = await readAsfConfigFile(folder, file);
  if (!text || !text.trim()) return null;
  try {
    return parseAsfJson(text);
  } catch {
    throw new Error(`${file} has a formatting mistake, so it was left untouched. Fix or remove it, then try again.`);
  }
}

/** Makes sure the files can work with Time Turner, changing only what is strictly needed. */
export async function prepareConfigForStart(
  settings: AppSettings,
  info: AsfFolderInfo,
  method?: SignInMethod
): Promise<{ settings: AppSettings; changed: string[] }> {
  const folder = settings.account.asfFolder;
  const changed: string[] = [];
  let next = settings;

  const write = async (file: string, obj: JsonObject, gameIds?: number[]) => {
    const text = pretty(obj);
    await writeAsfConfigFile(folder, file, text);
    next = withSync(next, info.folder, file, text, gameIds);
    changed.push(file);
  };

  const global = await readParsed(folder, 'ASF.json');
  if (!global) {
    await write('ASF.json', buildGlobalConfigObject(settings));
  } else {
    const patched = { ...global };
    if (patched.IPC === false) patched.IPC = true; // Time Turner talks to the engine through this
    if (method && patched.Headless === true) patched.Headless = false; // hides every sign-in question
    if (!sameContent(global, patched)) await write('ASF.json', patched);
  }

  const wanted = settings.account.botName || 'MainAccount';
  const name = info.botConfigs.find((n) => n.toLowerCase() === wanted.toLowerCase()) || wanted;
  const file = `${name}.json`;
  const existing = await readParsed(folder, file);
  const patched: JsonObject = existing ? { ...existing } : buildBotConfigObject(settings);

  if (method) {
    patched.Enabled = true;
    patched.UseLoginKeys = settings.account.rememberLogin;
    delete patched.PasswordFormat;
    delete patched.SteamLogin;
    delete patched.SteamPassword;
    if (method === 'password') {
      patched.SteamLogin = settings.account.steamLogin.trim();
      patched.SteamPassword = settings.account.steamPassword;
    }
    // An old saved session would silently sign in to the previous account
    await resetBotSession(folder, name);
  } else if (!patched.SteamLogin && settings.account.steamLogin.trim() && settings.account.rememberLogin) {
    // After a phone sign-in the engine knows the session but not the login name, and would ask for it
    patched.SteamLogin = settings.account.steamLogin.trim();
  }

  // Only the chosen games may run, also in the moments before Time Turner sends its instructions
  patched.FarmingPreferences = withoutCardFarming(patched.FarmingPreferences);
  const active = activeGameIds(settings);
  if (readGameIds(patched).some((id) => !active.includes(id))) patched.GamesPlayedWhileIdle = active;

  if (!existing || !sameContent(existing, patched)) {
    await write(file, patched, readGameIds(patched));
  }

  // ArchiSteamFarm signs in every account that is switched on, so the others must not collect cards either
  for (const other of info.botConfigs.filter((n) => n !== name)) {
    const raw = await readParsed(folder, `${other}.json`).catch(() => null);
    if (raw?.Enabled !== true) continue;
    const flag = withoutCardFarming(raw.FarmingPreferences);
    if (flag === raw.FarmingPreferences) continue;
    await writeAsfConfigFile(folder, `${other}.json`, pretty({ ...raw, FarmingPreferences: flag }));
    changed.push(`${other}.json`);
  }

  const account = { ...next.account, botName: name };
  if (method === 'phone') {
    // The phone decides which account signs in, so forget the previous one
    account.steamLogin = '';
    account.steamPassword = '';
  }
  return { settings: { ...next, account }, changed };
}

/** Writes the app's current settings to both files, skipping files that would not change. */
export async function saveConfigFiles(
  settings: AppSettings,
  info: AsfFolderInfo,
  beforeWrite: () => Promise<void>
): Promise<{ settings: AppSettings; changed: string[] }> {
  const folder = settings.account.asfFolder;
  const file = `${settings.account.botName || 'MainAccount'}.json`;
  const wanted: Array<[string, JsonObject]> = [
    ['ASF.json', buildGlobalConfigObject(settings)],
    [file, buildBotConfigObject(settings)],
  ];

  const pending: Array<[string, JsonObject]> = [];
  for (const [name, obj] of wanted) {
    const current = await readParsed(folder, name).catch(() => null);
    if (!current || !sameContent(current, obj)) pending.push([name, obj]);
  }
  if (pending.length === 0) return { settings, changed: [] };

  await beforeWrite();
  let next = settings;
  for (const [name, obj] of pending) {
    const text = pretty(obj);
    await writeAsfConfigFile(folder, name, text);
    next = withSync(next, info.folder, name, text, name === file ? readGameIds(obj) : undefined);
  }
  return { settings: next, changed: pending.map(([name]) => name) };
}
