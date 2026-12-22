import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Power,
  Terminal,
  Eye,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
} from 'lucide-react';
import {
  AppSettings,
  AsfBotSnapshot,
  AsfFolderInfo,
  HoursStore,
  PageId,
} from './types';
import {
  applyImportedBotJson,
  applyImportedGlobalJson,
  buildBotConfigObject,
  buildGlobalConfigObject,
  buildHoursCsv,
  buildSamplePreviewData,
  createDefaultSettings,
  createEmptyHoursStore,
  evaluateSchedule,
  makeEvent,
  todayKey,
} from './lib/defaults';
import {
  asfRequest,
  detectAsf,
  downloadAsf,
  isTauriEnv,
  listenTrayActions,
  loadHours,
  loadSettings,
  notifyUser,
  quitDesktopApp,
  readAsfConfigFile,
  saveHours,
  saveSettings,
  saveTextWithDialog,
  sendAsfStdin,
  startAsf,
  stopAsf,
  writeAsfConfigFile,
} from './lib/bridge';
import { NowPlayingPage } from './components/NowPlayingPage';
import { GamesHoursPage } from './components/GamesHoursPage';
import { RulesSchedulePage } from './components/RulesSchedulePage';
import { AccountSetupPage } from './components/AccountSetupPage';
import { TechnicalView } from './components/TechnicalView';
import { AboutPage } from './components/AboutPage';
import { OnboardingWizard } from './components/OnboardingWizard';
import logoSmallUrl from './assets/logo-128.png';

interface ToastItem {
  id: string;
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(createDefaultSettings);
  const [hours, setHours] = useState<HoursStore>(createEmptyHoursStore);
  const [hydrated, setHydrated] = useState(false);

  const [page, setPage] = useState<PageId>('now');
  const [asfInfo, setAsfInfo] = useState<AsfFolderInfo | null>(null);
  const [bot, setBot] = useState<AsfBotSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [pausedByUser, setPausedByUser] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<number | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [splashMinDone, setSplashMinDone] = useState(false);
  const [splashRemoved, setSplashRemoved] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setSplashMinDone(true), 1050);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (hydrated && splashMinDone) {
      const t = setTimeout(() => setSplashRemoved(true), 420);
      return () => clearTimeout(t);
    }
  }, [hydrated, splashMinDone]);

  const backupBeforePreview = useRef<{ settings: AppSettings; hours: HoursStore } | null>(null);
  const contentScrollRef = useRef<HTMLElement | null>(null);
  const settingsRef = useRef(settings);
  const hoursRef = useRef(hours);
  const botRef = useRef(bot);
  const lastAuthPromptRef = useRef<number>(0);
  const lastScheduleStateRef = useRef<boolean | null>(null);
  const saveTickCounter = useRef(0);

  settingsRef.current = settings;
  hoursRef.current = hours;
  botRef.current = bot;

  useEffect(() => {
    if (contentScrollRef.current) {
      contentScrollRef.current.scrollTop = 0;
    }
  }, [page, settings.viewMode]);

  const pushToast = useCallback(
    (message: string, level: ToastItem['level'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, level, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const logEvent = useCallback((level: ToastItem['level'], message: string) => {
    setHours((prev) => ({
      ...prev,
      events: [makeEvent(level, message), ...prev.events].slice(0, 120),
    }));
  }, []);

  const loadExistingFromFolder = useCallback(
    async (customFolder: string, baseSettings: AppSettings): Promise<{ info: AsfFolderInfo; settings: AppSettings; loadedExisting: boolean }> => {
      const info = await detectAsf(customFolder);
      setAsfInfo(info);
      let next = baseSettings;
      let loadedExisting = false;

      if (info.globalConfigExists) {
        try {
          const rawGlobal = await readAsfConfigFile(customFolder, 'ASF.json');
          if (rawGlobal) {
            const parsed = JSON.parse(rawGlobal);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              next = applyImportedGlobalJson(next, parsed as Record<string, unknown>);
              loadedExisting = true;
            }
          }
        } catch {
          // Leave existing file untouched if unreadable
        }
      }

      if (info.botConfigs.length > 0) {
        const preferred =
          info.botConfigs.find(
            (n) => n.toLowerCase() === (next.account.botName || '').toLowerCase()
          ) || info.botConfigs[0];
        try {
          const rawBot = await readAsfConfigFile(customFolder, `${preferred}.json`);
          if (rawBot) {
            const parsed = JSON.parse(rawBot);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              next = applyImportedBotJson(next, parsed as Record<string, unknown>, preferred);
              loadedExisting = true;
            }
          }
        } catch {
          // Leave existing file untouched if unreadable
        }
      }

      return { info, settings: next, loadedExisting };
    },
    []
  );

  // Load saved data once on startup
  useEffect(() => {
    (async () => {
      const [s, h] = await Promise.all([loadSettings(), loadHours()]);
      // Always open in the locked Cinema Glass Simple view on launch
      let nextSettings: AppSettings = { ...s, theme: 'dark', viewMode: 'simple' };
      if (isTauriEnv()) {
        try {
          const result = await loadExistingFromFolder(s.account.asfFolder, nextSettings);
          if (result.loadedExisting) {
            // Load existing ASF settings first without modifying files
            if (!s.onboardingCompleted || s.games.length === 0) {
              nextSettings = { ...result.settings, theme: 'dark', viewMode: 'simple' };
            }
          }
        } catch {
          // Ignore initial detect errors
        }
      }
      setSettings(nextSettings);
      setHours(h);
      setHydrated(true);
    })();
  }, [loadExistingFromFolder]);

  // Lock pure Dark Obsidian Cinema Glass theme across the entire app
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
  }, []);

  // Persist settings when changed (skip during preview mode so sample data never overwrites real data)
  useEffect(() => {
    if (!hydrated || previewMode) return;
    saveSettings(settings).catch(() => {});
  }, [settings, hydrated, previewMode]);

  // Persist hours helper
  const persistHoursNow = useCallback(
    (nextHours: HoursStore) => {
      if (previewMode) return;
      saveHours(nextHours).catch(() => {});
    },
    [previewMode]
  );

  const refreshAsfFolder = useCallback(async (overrideFolder?: string, forceImport = false) => {
    if (!isTauriEnv()) return;
    try {
      const targetFolder = overrideFolder ?? settingsRef.current.account.asfFolder;
      const result = await loadExistingFromFolder(targetFolder, settingsRef.current);
      if (result.loadedExisting && (forceImport || overrideFolder !== undefined)) {
        setSettings(result.settings);
        const foundName = result.info.botConfigs[0];
        pushToast(
          foundName
            ? `Loaded existing setup (${foundName}.json) without modifying your files.`
            : 'Loaded existing ASF.json without modifying your files.',
          'success'
        );
        logEvent('info', 'Detected and loaded existing ArchiSteamFarm settings.');
      }
    } catch {
      // Ignore
    }
  }, [loadExistingFromFolder, pushToast, logEvent]);

  const refreshLogs = useCallback(async () => {
    if (previewMode) return;
    if (!isTauriEnv()) return;
    try {
      const res = await asfRequest<{ Content?: string[] }>(
        settingsRef.current.account.ipcPort,
        'GET',
        '/Api/NLog/File?count=120',
        undefined,
        settingsRef.current.account.ipcPassword
      );
      if (res.ok && res.data?.Result?.Content) {
        setLogs(res.data.Result.Content);
      }
    } catch {
      // Ignore if offline
    }
  }, [previewMode]);

  const sendActiveGamesCommand = useCallback(
    async (gamesList: AppSettings['games']) => {
      if (!isTauriEnv() || previewMode || !connected) return;
      const s = settingsRef.current;
      const botName = botRef.current?.BotName || s.account.botName || 'MainAccount';
      if (s.mode === 'cards') {
        await asfRequest(
          s.account.ipcPort,
          'POST',
          '/Api/Command',
          { Command: `resume ${botName}` },
          s.account.ipcPassword
        ).catch(() => {});
        return;
      }

      const activeIds = gamesList
        .filter((g) => g.enabled && !g.limitReached)
        .map((g) => g.appId);

      // Combine chosen playtime games + trading card queue games in one Steam session
      if (s.mode === 'both' && s.runCardsAndGamesTogether) {
        const cardQueue = botRef.current?.CardsFarmer?.GamesToFarm || [];
        for (const cg of cardQueue) {
          if (cg.AppID > 0 && !activeIds.includes(cg.AppID)) {
            activeIds.push(cg.AppID);
          }
        }
      }

      const capped = activeIds.slice(0, 32);
      const cmd = capped.length > 0 ? `play ${botName} ${capped.join(',')}` : `reset ${botName}`;
      await asfRequest(
        s.account.ipcPort,
        'POST',
        '/Api/Command',
        { Command: cmd },
        s.account.ipcPassword
      ).catch(() => {});
    },
    [connected, previewMode]
  );

  // Poll ArchiSteamFarm status inside Windows app
  useEffect(() => {
    if (!hydrated || !isTauriEnv() || previewMode) return;

    const poll = async () => {
      const s = settingsRef.current;
      const botName = s.account.botName || 'MainAccount';
      try {
        const res = await asfRequest<Record<string, AsfBotSnapshot>>(
          s.account.ipcPort,
          'GET',
          '/Api/Bot/ASF',
          undefined,
          s.account.ipcPassword
        );
        if (res.ok && res.data?.Result) {
          setConnected(true);
          const botSnap =
            res.data.Result[botName] ||
            Object.entries(res.data.Result).find(
              ([k]) => k.toLowerCase() === botName.toLowerCase()
            )?.[1] ||
            Object.values(res.data.Result)[0] ||
            null;
          setBot(botSnap);

          // Notify on new Steam Guard prompt
          if (botSnap && botSnap.RequiredInput !== 0) {
            if (lastAuthPromptRef.current !== botSnap.RequiredInput) {
              lastAuthPromptRef.current = botSnap.RequiredInput;
              if (s.errors.notifyOnSteamGuard) {
                notifyUser(
                  'Time Turner — Steam Guard needed',
                  'Open Time Turner to approve sign-in on your phone or enter your code.'
                );
              }
              logEvent('warn', 'Steam requested Steam Guard verification.');
            }
          } else {
            lastAuthPromptRef.current = 0;
          }

          // Enforce weekly schedule automatically
          const sched = evaluateSchedule(s.schedule);
          if (lastScheduleStateRef.current !== null && lastScheduleStateRef.current !== sched.allowed) {
            if (!sched.allowed) {
              await asfRequest(
                s.account.ipcPort,
                'POST',
                `/Api/Bot/${encodeURIComponent(botName)}/Pause`,
                { Permanent: true, ResumeInSeconds: 0 },
                s.account.ipcPassword
              ).catch(() => {});
              logEvent('warn', `Schedule quiet hours started — paused automatically.`);
              if (s.errors.notifyOnScheduleChange) {
                notifyUser('Time Turner paused', sched.reason);
              }
            } else if (!pausedByUser) {
              await asfRequest(
                s.account.ipcPort,
                'POST',
                `/Api/Bot/${encodeURIComponent(botName)}/Resume`,
                undefined,
                s.account.ipcPassword
              ).catch(() => {});
              await sendActiveGamesCommand(s.games);
              logEvent('success', 'Schedule active window started — resumed automatically.');
              if (s.errors.notifyOnScheduleChange) {
                notifyUser('Time Turner resumed', sched.reason);
              }
            }
          }
          lastScheduleStateRef.current = sched.allowed;
        } else {
          setConnected(false);
          setBot(null);
        }
      } catch {
        setConnected(false);
        setBot(null);
      }
      refreshLogs();
    };

    poll();
    const fastPoll = !connected || !bot?.IsConnectedAndLoggedOn || bot.RequiredInput !== 0 || Boolean(bot.QrChallengeURL);
    const timer = setInterval(poll, fastPoll ? 1500 : 5000);
    return () => clearInterval(timer);
  }, [hydrated, previewMode, pausedByUser, connected, bot?.IsConnectedAndLoggedOn, bot?.RequiredInput, bot?.QrChallengeURL, refreshLogs, logEvent, sendActiveGamesCommand]);

  // Live 1-second timer & per-game hour-limit enforcement
  useEffect(() => {
    if (!hydrated) return;

    const tick = setInterval(() => {
      const s = settingsRef.current;
      const sched = evaluateSchedule(s.schedule);
      const isLiveRunning =
        !pausedByUser &&
        sched.allowed &&
        (previewMode || (connected && Boolean(bot?.IsConnectedAndLoggedOn)));

      if (!isLiveRunning) return;

      const today = todayKey();
      const runningGames =
        s.mode === 'cards'
          ? []
          : s.games.filter((g) => g.enabled && !g.limitReached);

      if (runningGames.length === 0) return;

      let limitHitNames: string[] = [];
      const newlyLimitedIds = new Set<number>();

      setHours((prev) => {
        const nextGames = { ...prev.games };
        const nowIso = new Date().toISOString();

        for (const g of runningGames) {
          const key = String(g.appId);
          const existing = nextGames[key] || {
            appId: g.appId,
            name: g.name,
            headerImage: g.headerImage,
            sessionSeconds: 0,
            dailySeconds: {},
            totalSeconds: 0,
          };
          const newSession = existing.sessionSeconds + 1;
          const newDaily = (existing.dailySeconds[today] || 0) + 1;
          const newTotal = existing.totalSeconds + 1;

          nextGames[key] = {
            ...existing,
            name: g.name,
            headerImage: g.headerImage,
            sessionSeconds: newSession,
            dailySeconds: { ...existing.dailySeconds, [today]: newDaily },
            totalSeconds: newTotal,
            lastRunAt: nowIso,
          };

          if (g.hourLimit != null && newTotal >= g.hourLimit * 3600) {
            newlyLimitedIds.add(g.appId);
            limitHitNames.push(`${g.name} (${g.hourLimit}h)`);
          }
        }

        const updated: HoursStore = { ...prev, games: nextGames };
        saveTickCounter.current += 1;
        if (saveTickCounter.current >= 15) {
          saveTickCounter.current = 0;
          persistHoursNow(updated);
        }
        return updated;
      });

      if (newlyLimitedIds.size > 0) {
        const updatedGames = s.games.map((g) =>
          newlyLimitedIds.has(g.appId) || s.stopAllOnAnyLimit
            ? newlyLimitedIds.has(g.appId)
              ? { ...g, enabled: false, limitReached: true, limitReachedAt: new Date().toISOString() }
              : { ...g, enabled: false }
            : g
        );
        setSettings((prev) => ({ ...prev, games: updatedGames }));
        if (s.stopAllOnAnyLimit) {
          setPausedByUser(true);
        }
        const msg = s.stopAllOnAnyLimit
          ? `${limitHitNames.join(', ')} reached its hour limit — stopped all games.`
          : `${limitHitNames.join(', ')} reached its hour limit and stopped. Other games kept running.`;
        logEvent('warn', msg);
        pushToast(msg, 'warn');
        if (s.errors.notifyOnLimitHit) {
          notifyUser('Time Turner — Hour limit reached', msg);
        }
        sendActiveGamesCommand(updatedGames);
      }
    }, 1000);

    return () => clearInterval(tick);
  }, [hydrated, pausedByUser, previewMode, connected, bot, logEvent, pushToast, persistHoursNow, sendActiveGamesCommand]);

  // Listen to Windows clock tray actions
  useEffect(() => {
    let cleanup: (() => void) | null = null;
    listenTrayActions((action) => {
      if (action === 'resume') {
        handleStartOrResume();
      } else if (action === 'pause') {
        handlePauseAll();
      }
    }).then((unlisten) => {
      if (unlisten) cleanup = unlisten;
    });
    return () => {
      cleanup?.();
    };
  });

  const handleTogglePreview = () => {
    if (!previewMode) {
      backupBeforePreview.current = { settings, hours };
      const sample = buildSamplePreviewData();
      setSettings((prev) => ({
        ...prev,
        mode: 'both',
        games: sample.games,
      }));
      setHours(sample.hours);
      setBot(sample.bot);
      setLogs(sample.logs);
      setPausedByUser(false);
      setPreviewMode(true);
      pushToast('Sample preview active — your real saved data is untouched.', 'info');
    } else {
      setPreviewMode(false);
      if (backupBeforePreview.current) {
        setSettings(backupBeforePreview.current.settings);
        setHours(backupBeforePreview.current.hours);
        backupBeforePreview.current = null;
      }
      setBot(null);
      setLogs([]);
      pushToast('Exited sample preview.', 'info');
    }
  };

  const handleStartOrResume = async () => {
    setPausedByUser(false);
    if (previewMode) {
      pushToast('Resumed all active sample games.', 'success');
      logEvent('success', 'Resumed running sample games.');
      return;
    }
    const botName = botRef.current?.BotName || settings.account.botName || 'MainAccount';
    if (!connected) {
      pushToast('Start ArchiSteamFarm from Account & Setup first.', 'warn');
      setPage('account');
      return;
    }
    try {
      await asfRequest(
        settings.account.ipcPort,
        'POST',
        `/Api/Bot/${encodeURIComponent(botName)}/Resume`,
        undefined,
        settings.account.ipcPassword
      );
      await sendActiveGamesCommand(settings.games);
      logEvent('success', 'Started / resumed running your active games.');
      pushToast('Running your active games.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not resume games.', 'error');
    }
  };

  const handlePauseAll = async () => {
    setPausedByUser(true);
    if (previewMode) {
      pushToast('Paused all sample games.', 'info');
      logEvent('info', 'Paused all games.');
      return;
    }
    const botName = botRef.current?.BotName || settings.account.botName || 'MainAccount';
    if (!connected) return;
    try {
      await asfRequest(
        settings.account.ipcPort,
        'POST',
        `/Api/Bot/${encodeURIComponent(botName)}/Pause`,
        { Permanent: true, ResumeInSeconds: 0 },
        settings.account.ipcPassword
      );
      await asfRequest(
        settings.account.ipcPort,
        'POST',
        '/Api/Command',
        { Command: `reset ${botName}` },
        settings.account.ipcPassword
      );
      logEvent('info', 'Paused all games.');
      pushToast('All games paused.', 'info');
    } catch {
      pushToast('Could not reach ArchiSteamFarm to pause.', 'error');
    }
  };

  const handleStopEngine = async () => {
    try {
      await stopAsf(settings.account.ipcPort, settings.account.ipcPassword);
      setConnected(false);
      setBot(null);
      await refreshAsfFolder();
      logEvent('info', 'Stopped ArchiSteamFarm engine.');
      pushToast('ArchiSteamFarm stopped.', 'info');
    } catch {
      pushToast('Could not stop ArchiSteamFarm cleanly.', 'error');
    }
  };

  const handleAddGame = (appId: number, name: string, headerImage: string) => {
    if (settings.games.some((g) => g.appId === appId)) {
      pushToast(`${name} is already in your list.`, 'info');
      return;
    }
    const nextGames = [
      ...settings.games,
      { appId, name, headerImage, enabled: true, hourLimit: null, limitReached: false },
    ];
    setSettings((prev) => ({ ...prev, games: nextGames }));
    logEvent('success', `Added ${name} (#${appId}).`);
    pushToast(`Added ${name}.`, 'success');
    if (connected && !pausedByUser) sendActiveGamesCommand(nextGames);
  };

  const handleRemoveGame = (appId: number) => {
    const target = settings.games.find((g) => g.appId === appId);
    const nextGames = settings.games.filter((g) => g.appId !== appId);
    setSettings((prev) => ({ ...prev, games: nextGames }));
    if (target) {
      logEvent('info', `Removed ${target.name} from active list.`);
      pushToast(`Removed ${target.name}.`, 'info');
    }
    if (connected && !pausedByUser) sendActiveGamesCommand(nextGames);
  };

  const handleToggleGame = (appId: number) => {
    const nextGames = settings.games.map((g) =>
      g.appId === appId ? { ...g, enabled: !g.enabled } : g
    );
    setSettings((prev) => ({ ...prev, games: nextGames }));
    const changed = nextGames.find((g) => g.appId === appId);
    if (changed) {
      logEvent('info', `${changed.enabled ? 'Started' : 'Paused'} ${changed.name}.`);
      pushToast(`${changed.name} ${changed.enabled ? 'active' : 'paused'}.`, 'info');
    }
    if (connected && !pausedByUser) sendActiveGamesCommand(nextGames);
  };

  const handleResetGameLimit = (appId: number) => {
    const nextGames = settings.games.map((g) =>
      g.appId === appId ? { ...g, enabled: true, limitReached: false, limitReachedAt: undefined } : g
    );
    setSettings((prev) => ({ ...prev, games: nextGames }));
    setHours((prev) => {
      const key = String(appId);
      const stat = prev.games[key];
      if (!stat) return prev;
      const updated = {
        ...prev,
        games: {
          ...prev.games,
          [key]: { ...stat, sessionSeconds: 0, totalSeconds: 0 },
        },
      };
      persistHoursNow(updated);
      return updated;
    });
    pushToast('Game limit cleared — ready to run again.', 'success');
    if (connected && !pausedByUser) sendActiveGamesCommand(nextGames);
  };

  const handleSetGameLimit = (appId: number, limitHours: number | null) => {
    setSettings((prev) => ({
      ...prev,
      games: prev.games.map((g) =>
        g.appId === appId ? { ...g, hourLimit: limitHours, limitReached: false } : g
      ),
    }));
  };

  const handleResetGameHours = (appId: number) => {
    const today = todayKey();
    setHours((prev) => {
      const key = String(appId);
      const stat = prev.games[key];
      if (!stat) return prev;
      const updated: HoursStore = {
        ...prev,
        games: {
          ...prev.games,
          [key]: {
            ...stat,
            sessionSeconds: 0,
            dailySeconds: { ...stat.dailySeconds, [today]: 0 },
            totalSeconds: 0,
          },
        },
      };
      persistHoursNow(updated);
      return updated;
    });
    pushToast('Logged hours reset for that game.', 'info');
  };

  const handleResetSessionAll = () => {
    setHours((prev) => {
      const nextGames: HoursStore['games'] = {};
      for (const [k, v] of Object.entries(prev.games)) {
        nextGames[k] = { ...v, sessionSeconds: 0 };
      }
      const updated = { ...prev, games: nextGames };
      persistHoursNow(updated);
      return updated;
    });
    pushToast('Session timers reset to zero.', 'info');
  };

  const handleExportCsv = async () => {
    const csv = buildHoursCsv(settings, hours);
    const fileName = `Time-Turner-Hours-${todayKey()}.csv`;
    const ok = await saveTextWithDialog(fileName, csv, 'Spreadsheet (CSV)', 'csv');
    if (ok) {
      pushToast(`Saved ${fileName}.`, 'success');
      logEvent('success', `Exported logged hours to ${fileName}.`);
    }
  };

  const handleDownloadAsf = async () => {
    try {
      const msg = await downloadAsf(settings.account.asfFolder);
      pushToast(msg, 'success');
      logEvent('success', msg);
      await refreshAsfFolder();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download failed.';
      pushToast(msg, 'error');
      logEvent('error', msg);
    }
  };

  const handleGenerateAndSaveJson = async () => {
    const globalText = JSON.stringify(buildGlobalConfigObject(settings), null, 2);
    const botFileName = `${settings.account.botName || 'MainAccount'}.json`;
    const botText = JSON.stringify(buildBotConfigObject(settings), null, 2);

    if (!isTauriEnv()) {
      pushToast('Generated JSON updated — switch to Technical view to inspect or export files.', 'success');
      return;
    }

    try {
      await writeAsfConfigFile(settings.account.asfFolder, 'ASF.json', globalText);
      await writeAsfConfigFile(settings.account.asfFolder, botFileName, botText);
      await refreshAsfFolder();
      logEvent('success', `Generated and saved ASF.json and ${botFileName}.`);
      pushToast(`Saved ASF.json and ${botFileName}.`, 'success');
      if (connected) {
        await sendActiveGamesCommand(settings.games);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save JSON files.';
      pushToast(msg, 'error');
      logEvent('error', msg);
    }
  };

  const handleStartAsf = async (options?: {
    forceWriteCredentials?: boolean;
    method?: 'phone' | 'password';
  }) => {
    try {
      if (connected) {
        pushToast('ArchiSteamFarm is already running and connected.', 'info');
        return;
      }

      const info = await detectAsf(settings.account.asfFolder);
      setAsfInfo(info);

      // Ensure ASF.json exists — and if explicitly picking QR sign-in while an existing file has Headless: true,
      // switch Headless to false (saving a .bak backup) so Steam QR sign-in is allowed to appear.
      const globalNeedsHeadlessFix =
        options?.method === 'phone' && settings.extraGlobalJson.Headless === true;
      if (!info.globalConfigExists || globalNeedsHeadlessFix) {
        const globalText = JSON.stringify(buildGlobalConfigObject(settings), null, 2);
        await writeAsfConfigFile(settings.account.asfFolder, 'ASF.json', globalText);
        logEvent(
          'info',
          globalNeedsHeadlessFix
            ? 'Updated ASF.json (backup saved) to allow Steam QR sign-in.'
            : 'Created initial ASF.json (no existing file found).'
        );
      }

      // Respect existing files by default; only write <Bot>.json when missing OR when the user explicitly
      // submitted sign-in credentials from the setup guide (creating a .bak backup automatically).
      if (info.botConfigs.length === 0 || options?.forceWriteCredentials) {
        const configuredName = settings.account.botName || 'MainAccount';
        const targetStem =
          info.botConfigs.find((n) => n.toLowerCase() === configuredName.toLowerCase()) ||
          configuredName;
        const botFileName = `${targetStem}.json`;
        const botObj = buildBotConfigObject(settings);
        if (options?.method === 'phone') {
          delete botObj.SteamLogin;
          delete botObj.SteamPassword;
        }
        const botText = JSON.stringify(botObj, null, 2);
        await writeAsfConfigFile(settings.account.asfFolder, botFileName, botText);
        logEvent(
          'info',
          info.botConfigs.length === 0
            ? `Created initial ${botFileName} (no existing profile found).`
            : `Updated ${botFileName} with your chosen sign-in method (backup saved).`
        );
      }

      const msg = await startAsf(settings.account.asfFolder);
      pushToast(
        info.botConfigs.length > 0 && !options?.forceWriteCredentials
          ? 'Started using your existing ArchiSteamFarm files (unchanged).'
          : msg,
        'success'
      );
      logEvent(
        'success',
        info.botConfigs.length > 0 && !options?.forceWriteCredentials
          ? `Started ArchiSteamFarm using existing ${info.botConfigs[0]}.json without modifying it.`
          : msg
      );
      await refreshAsfFolder();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not start ArchiSteamFarm.';
      pushToast(msg, 'error');
      logEvent('error', msg);
    }
  };

  const handleSendAuthInput = async (type: number, value: string, options?: { silent?: boolean }) => {
    const botName = botRef.current?.BotName || settings.account.botName || 'MainAccount';
    const hasActiveQr = Boolean(botRef.current?.QrChallengeURL);
    const isCancelActiveQr = type === 8 && hasActiveQr && value.trim().toUpperCase() === 'N';
    const isConsoleReadLinePrompt = (type === 8 && !hasActiveQr) || type === 1 || type === 3 || type === 5;
    const isMaskedPrompt = type === 2 || type === 4 || type === 6;

    try {
      let sentViaStdin = false;
      if (isConsoleReadLinePrompt && !isCancelActiveQr) {
        sentViaStdin = await sendAsfStdin(value).catch(() => false);
      }

      if (sentViaStdin) {
        if (!options?.silent) {
          pushToast('Sent to Steam — checking sign-in…', 'success');
        }
        logEvent(
          'info',
          type === 8
            ? `Selected ${value.toUpperCase() === 'Y' ? 'phone QR' : 'username & password'} sign-in.`
            : 'Submitted Steam Guard verification input.'
        );
        return;
      }

      if (isMaskedPrompt) {
        pushToast(
          'Please save your Steam password in Account → JSON settings (or Step 3) and reconnect — ASF cannot read hidden passwords in background mode.',
          'warn'
        );
        return;
      }

      const res = await asfRequest(
        settings.account.ipcPort,
        'POST',
        `/Api/Bot/${encodeURIComponent(botName)}/Input`,
        { Type: type, Value: value },
        settings.account.ipcPassword
      );
      if (res.ok && res.data?.Success !== false) {
        if (!options?.silent) {
          pushToast('Sent to Steam — checking sign-in…', 'success');
        }
        logEvent('info', 'Submitted Steam Guard verification input.');
      } else if (!options?.silent) {
        pushToast(res.data?.Message || 'Steam did not accept that input.', 'error');
      }
    } catch (err) {
      if (!options?.silent) {
        pushToast(err instanceof Error ? err.message : 'Failed to send input.', 'error');
      }
    }
  };

  const handleSendCommand = async (command: string): Promise<string> => {
    if (previewMode) {
      return `[Sample Preview] Simulated response for "${command}": OK`;
    }
    if (!isTauriEnv() || !connected) {
      return 'ArchiSteamFarm is not connected yet. Start the engine from Account & Setup.';
    }
    try {
      const res = await asfRequest<string>(
        settings.account.ipcPort,
        'POST',
        '/Api/Command',
        { Command: command },
        settings.account.ipcPassword
      );
      return res.data?.Result || res.data?.Message || res.raw;
    } catch (err) {
      return err instanceof Error ? err.message : 'Command failed.';
    }
  };

  const needsAuth = Boolean(bot && (bot.RequiredInput !== 0 || bot.QrChallengeURL));
  const activeCount = settings.games.filter((g) => g.enabled && !g.limitReached).length;

  const sidebarStatusDot = needsAuth
    ? 'warn'
    : previewMode || (connected && bot?.IsConnectedAndLoggedOn && !pausedByUser)
      ? 'ok'
      : asfInfo?.processRunning || pausedByUser
        ? 'warn'
        : 'neutral';

  const sidebarStatusText = needsAuth
    ? 'Steam Guard needed'
    : previewMode
      ? 'Sample preview'
      : connected && bot?.IsConnectedAndLoggedOn
        ? pausedByUser
          ? 'Paused'
          : 'Connected'
        : asfInfo?.processRunning
          ? 'Starting engine…'
          : 'Engine stopped';

  const focusedArtGame =
    settings.games.find((g) => g.appId === selectedAppId) ||
    settings.games[0] ||
    null;

  return (
    <div className="app-shell">
      <div className="ambient-layer" aria-hidden="true">
        {focusedArtGame?.headerImage && (
          <img
            src={focusedArtGame.headerImage}
            alt=""
            className="ambient-img"
          />
        )}
        <div className="ambient-vignette" />
      </div>

      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="brand"
            onClick={() => {
              setSettings((p) => ({ ...p, viewMode: 'simple' }));
              setPage('now');
            }}
          >
            <img src={logoSmallUrl} alt="Time Turner" className="brand-logo" />
            <span className="brand-name">Time Turner</span>
          </button>

          <nav className="top-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`top-nav-item ${page === 'now' && settings.viewMode === 'simple' ? 'active' : ''}`}
              onClick={() => {
                setSettings((p) => ({ ...p, viewMode: 'simple' }));
                setPage('now');
              }}
            >
              Now playing
              {activeCount > 0 && <span className="nav-count">{activeCount}</span>}
            </button>
            <button
              type="button"
              className={`top-nav-item ${page === 'games' && settings.viewMode === 'simple' ? 'active' : ''}`}
              onClick={() => {
                setSettings((p) => ({ ...p, viewMode: 'simple' }));
                setPage('games');
              }}
            >
              Games & hours
            </button>
            <button
              type="button"
              className={`top-nav-item ${page === 'rules' && settings.viewMode === 'simple' ? 'active' : ''}`}
              onClick={() => {
                setSettings((p) => ({ ...p, viewMode: 'simple' }));
                setPage('rules');
              }}
            >
              Rules & schedule
            </button>
            <button
              type="button"
              className={`top-nav-item ${page === 'account' && settings.viewMode === 'simple' ? 'active' : ''}`}
              onClick={() => {
                setSettings((p) => ({ ...p, viewMode: 'simple' }));
                setPage('account');
              }}
            >
              Account
              {needsAuth && <span className="nav-count warn">!</span>}
            </button>
            <button
              type="button"
              className={`top-nav-item ${page === 'about' && settings.viewMode === 'simple' ? 'active' : ''}`}
              onClick={() => {
                setSettings((p) => ({ ...p, viewMode: 'simple' }));
                setPage('about');
              }}
            >
              About
            </button>
          </nav>
        </div>

        <div className="topbar-controls">
          <span className="status-chip">
            <span className={`status-dot ${sidebarStatusDot === 'neutral' ? '' : sidebarStatusDot}`} />
            {sidebarStatusText}
          </span>

          <div className="segmented" role="group" aria-label="Switch between simple and technical view">
            <button
              type="button"
              className={settings.viewMode === 'simple' ? 'active brass' : ''}
              onClick={() => setSettings((p) => ({ ...p, viewMode: 'simple' }))}
            >
              <Eye size={13} />
              Simple
            </button>
            <button
              type="button"
              className={settings.viewMode === 'technical' ? 'active brass' : ''}
              onClick={() => setSettings((p) => ({ ...p, viewMode: 'technical' }))}
            >
              <Terminal size={13} />
              Technical
            </button>
          </div>

          {isTauriEnv() && (
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Quit Time Turner completely"
              title="Quit Time Turner completely"
              onClick={quitDesktopApp}
            >
              <Power size={15} />
            </button>
          )}
        </div>
      </header>

      <main ref={contentScrollRef} className="content-scroll">
        {settings.viewMode === 'technical' ? (
          <TechnicalView
            settings={settings}
            logs={logs}
            connected={connected}
            onRefreshLogs={refreshLogs}
            onSendCommand={handleSendCommand}
          />
        ) : page === 'now' ? (
          <NowPlayingPage
            settings={settings}
            hours={hours}
            bot={bot}
            connected={connected}
            engineRunning={Boolean(asfInfo?.processRunning)}
            pausedByUser={pausedByUser}
            previewMode={previewMode}
            selectedAppId={selectedAppId}
            onSelectGame={setSelectedAppId}
            onStartOrResume={handleStartOrResume}
            onPauseAll={handlePauseAll}
            onStopEngine={handleStopEngine}
            onToggleGame={handleToggleGame}
            onRemoveGame={handleRemoveGame}
            onResetGameLimit={handleResetGameLimit}
            onNavigate={setPage}
            onSwitchToTechnical={() => setSettings((p) => ({ ...p, viewMode: 'technical' }))}
            onTogglePreview={handleTogglePreview}
          />
        ) : page === 'games' ? (
          <GamesHoursPage
            settings={settings}
            hours={hours}
            onAddGame={handleAddGame}
            onRemoveGame={handleRemoveGame}
            onToggleGame={handleToggleGame}
            onSetGameLimit={handleSetGameLimit}
            onResetGameHours={handleResetGameHours}
            onResetSessionAll={handleResetSessionAll}
            onExportCsv={handleExportCsv}
          />
        ) : page === 'rules' ? (
          <RulesSchedulePage
            settings={settings}
            onChange={setSettings}
            onSaveAndApply={handleGenerateAndSaveJson}
          />
        ) : page === 'account' ? (
          <AccountSetupPage
            settings={settings}
            asfInfo={asfInfo}
            bot={bot}
            connected={connected}
            onChange={setSettings}
            onRefreshFolder={refreshAsfFolder}
            onDownloadAsf={handleDownloadAsf}
            onGenerateAndSaveJson={handleGenerateAndSaveJson}
            onStartAsf={() => handleStartAsf()}
            onStopAsf={handleStopEngine}
            onSendAuthInput={handleSendAuthInput}
            onNotify={pushToast}
            onSwitchToTechnical={() => setSettings((p) => ({ ...p, viewMode: 'technical' }))}
            onOpenWizard={() => setShowWizard(true)}
          />
        ) : (
          <AboutPage />
        )}
      </main>

      {hydrated && (!settings.onboardingCompleted || showWizard) && (
        <OnboardingWizard
          settings={settings}
          asfInfo={asfInfo}
          bot={bot}
          logs={logs}
          connected={connected}
          onChange={setSettings}
          onRefreshFolder={refreshAsfFolder}
          onDownloadAsf={handleDownloadAsf}
          onStartAsf={handleStartAsf}
          onCancelConnect={handleStopEngine}
          onSendAuthInput={handleSendAuthInput}
          onNotify={pushToast}
          onComplete={(goToPage) => {
            setSettings((prev) => ({ ...prev, onboardingCompleted: true, viewMode: 'simple' }));
            setShowWizard(false);
            if (goToPage) setPage(goToPage);
          }}
        />
      )}

      {!splashRemoved && (
        <div
          className={`splash-screen ${hydrated && splashMinDone ? 'fading' : ''}`}
          aria-hidden={hydrated && splashMinDone}
        >
          <img src={logoSmallUrl} alt="Time Turner" className="splash-logo" />
          <div className="splash-title">Time Turner</div>
          <div className="splash-rule" />
        </div>
      )}

      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              {t.level === 'success' ? (
                <CheckCircle2 size={16} style={{ color: 'var(--ok)', flexShrink: 0 }} />
              ) : t.level === 'warn' ? (
                <AlertTriangle size={16} style={{ color: 'var(--warn)', flexShrink: 0 }} />
              ) : t.level === 'error' ? (
                <XCircle size={16} style={{ color: 'var(--danger)', flexShrink: 0 }} />
              ) : (
                <Info size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              )}
              <span>{t.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export default App;
