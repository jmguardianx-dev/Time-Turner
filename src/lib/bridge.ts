import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { openUrl } from '@tauri-apps/plugin-opener';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import {
  AppSettings,
  AsfFolderInfo,
  HoursStore,
  SteamSearchItem,
} from '../types';
import { createDefaultSettings, createEmptyHoursStore, steamHeaderUrl } from './defaults';

export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const LS_SETTINGS_KEY = 'time_turner_settings_v1';
const LS_HOURS_KEY = 'time_turner_hours_v1';

export async function loadSettings(): Promise<AppSettings> {
  if (isTauriEnv()) {
    try {
      const raw = await invoke<string | null>('load_json_store', { name: 'settings' });
      if (raw) {
        return mergeWithDefaults(JSON.parse(raw));
      }
    } catch {
      // Fall through to defaults
    }
  } else {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (raw) {
      try {
        return mergeWithDefaults(JSON.parse(raw));
      } catch {
        // Fall through to defaults
      }
    }
  }
  return createDefaultSettings();
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const payload = JSON.stringify(settings, null, 2);
  if (isTauriEnv()) {
    await invoke('save_json_store', { name: 'settings', content: payload });
  } else {
    localStorage.setItem(LS_SETTINGS_KEY, payload);
  }
}

export async function loadHours(): Promise<HoursStore> {
  if (isTauriEnv()) {
    try {
      const raw = await invoke<string | null>('load_json_store', { name: 'hours' });
      if (raw) return { ...createEmptyHoursStore(), ...JSON.parse(raw) };
    } catch {
      // Fall through
    }
  } else {
    const raw = localStorage.getItem(LS_HOURS_KEY);
    if (raw) {
      try {
        return { ...createEmptyHoursStore(), ...JSON.parse(raw) };
      } catch {
        // Fall through
      }
    }
  }
  return createEmptyHoursStore();
}

export async function saveHours(hours: HoursStore): Promise<void> {
  const payload = JSON.stringify(hours, null, 2);
  if (isTauriEnv()) {
    await invoke('save_json_store', { name: 'hours', content: payload });
  } else {
    localStorage.setItem(LS_HOURS_KEY, payload);
  }
}

function mergeWithDefaults(partial: Partial<AppSettings>): AppSettings {
  const d = createDefaultSettings();
  return {
    ...d,
    ...partial,
    // Lock pure Dark Obsidian Cinema Glass across the whole app
    theme: 'dark',
    // Existing installs from v1.0.0 / v1.0.1 won't have this flag — skip the first-time wizard on updates
    onboardingCompleted:
      typeof partial.onboardingCompleted === 'boolean' ? partial.onboardingCompleted : true,
    account: { ...d.account, ...(partial.account || {}) },
    schedule: { ...d.schedule, ...(partial.schedule || {}) },
    safety: { ...d.safety, ...(partial.safety || {}) },
    trading: { ...d.trading, ...(partial.trading || {}) },
    errors: { ...d.errors, ...(partial.errors || {}) },
    limits: { ...d.limits, ...(partial.limits || {}) },
    games: Array.isArray(partial.games) ? partial.games : [],
    extraGlobalJson: partial.extraGlobalJson || {},
    extraBotJson: partial.extraBotJson || {},
  };
}

export async function detectAsf(customPath?: string): Promise<AsfFolderInfo> {
  if (!isTauriEnv()) {
    return {
      folder: 'Windows app mode required',
      exePath: 'ArchiSteamFarm.exe',
      installed: false,
      configDir: 'config/',
      globalConfigExists: false,
      botConfigs: [],
      processRunning: false,
    };
  }
  return invoke<AsfFolderInfo>('detect_asf', {
    customPath: customPath && customPath.trim() ? customPath.trim() : null,
  });
}

export async function downloadAsf(customPath?: string): Promise<string> {
  if (!isTauriEnv()) {
    throw new Error('Downloading ArchiSteamFarm is available inside the Windows desktop app.');
  }
  return invoke<string>('download_asf', {
    customPath: customPath && customPath.trim() ? customPath.trim() : null,
  });
}

export async function startAsf(customPath?: string): Promise<string> {
  if (!isTauriEnv()) {
    throw new Error('Starting ArchiSteamFarm is available inside the Windows desktop app.');
  }
  return invoke<string>('start_asf', {
    customPath: customPath && customPath.trim() ? customPath.trim() : null,
  });
}

export async function stopAsf(port: number, ipcPassword?: string): Promise<void> {
  if (!isTauriEnv()) return;
  await invoke('stop_asf', {
    port,
    ipcPassword: ipcPassword || null,
  });
}

export async function sendAsfStdin(value: string): Promise<boolean> {
  if (!isTauriEnv()) return false;
  return invoke<boolean>('send_asf_stdin', { value });
}

export async function readAsfConfigFile(
  customPath: string | undefined,
  fileName: string
): Promise<string | null> {
  if (!isTauriEnv()) return null;
  return invoke<string | null>('read_asf_config_file', {
    customPath: customPath && customPath.trim() ? customPath.trim() : null,
    fileName,
  });
}

export async function writeAsfConfigFile(
  customPath: string | undefined,
  fileName: string,
  jsonContent: string
): Promise<string> {
  if (!isTauriEnv()) {
    throw new Error('Writing files to the ASF config folder is available inside the Windows desktop app.');
  }
  return invoke<string>('write_asf_config_file', {
    customPath: customPath && customPath.trim() ? customPath.trim() : null,
    fileName,
    jsonContent,
  });
}

export async function asfRequest<T = unknown>(
  port: number,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
  ipcPassword?: string
): Promise<{ ok: boolean; status: number; data: { Success?: boolean; Message?: string; Result?: T } | null; raw: string }> {
  if (!isTauriEnv()) {
    throw new Error('Not running inside desktop app');
  }
  const result = await invoke<{ ok: boolean; status: number; body: string }>('asf_request', {
    port,
    method,
    path,
    body: body !== undefined ? JSON.stringify(body) : null,
    ipcPassword: ipcPassword || null,
  });
  let parsed: { Success?: boolean; Message?: string; Result?: T } | null = null;
  try {
    parsed = JSON.parse(result.body);
  } catch {
    parsed = null;
  }
  return { ok: result.ok, status: result.status, data: parsed, raw: result.body };
}

export async function searchSteamGames(query: string): Promise<SteamSearchItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  if (isTauriEnv()) {
    return invoke<SteamSearchItem[]>('search_steam_games', { query: trimmed });
  }

  // Fallback for browser preview: try public Steam store search or return empty cleanly
  try {
    const res = await fetch(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(trimmed)}&l=english&cc=US`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const items = Array.isArray(data?.items) ? data.items : [];
    return items.slice(0, 12).map((item: { id: number; name: string; tiny_image?: string }) => ({
      appId: item.id,
      name: item.name,
      tinyImage: item.tiny_image || '',
      headerImage: steamHeaderUrl(item.id),
    }));
  } catch {
    return [];
  }
}

export async function notifyUser(title: string, body: string): Promise<void> {
  if (isTauriEnv()) {
    try {
      await invoke('show_notification', { title, body });
    } catch {
      // Ignore notification errors silently
    }
  }
}

export async function pickFolder(): Promise<string | null> {
  if (!isTauriEnv()) return null;
  const selected = await open({ directory: true, multiple: false, title: 'Choose your ArchiSteamFarm folder' });
  return typeof selected === 'string' ? selected : null;
}

export async function pickAndReadJson(): Promise<{ name: string; content: string } | null> {
  if (isTauriEnv()) {
    const selected = await open({
      multiple: false,
      title: 'Import an existing JSON settings file',
      filters: [{ name: 'JSON settings file', extensions: ['json'] }],
    });
    if (typeof selected !== 'string') return null;
    const content = await invoke<string>('read_external_file', { path: selected });
    const parts = selected.split(/[\\/]/);
    const name = parts[parts.length - 1] || 'config.json';
    return { name, content };
  }

  // Browser fallback file picker
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const content = await file.text();
      resolve({ name: file.name, content });
    };
    input.click();
  });
}

export async function saveTextWithDialog(
  defaultFileName: string,
  content: string,
  filterName: string,
  ext: string
): Promise<boolean> {
  if (isTauriEnv()) {
    const target = await save({
      defaultPath: defaultFileName,
      filters: [{ name: filterName, extensions: [ext] }],
    });
    if (!target) return false;
    await invoke('write_external_file', { path: target, content });
    return true;
  }

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultFileName;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function openExternalLink(url: string): Promise<void> {
  if (isTauriEnv()) {
    await openUrl(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function quitDesktopApp(): Promise<void> {
  if (isTauriEnv()) {
    await invoke('quit_app');
  }
}

export async function listenTrayActions(
  handler: (action: string) => void
): Promise<UnlistenFn | null> {
  if (!isTauriEnv()) return null;
  return listen<string>('tray-action', (event) => handler(event.payload));
}
