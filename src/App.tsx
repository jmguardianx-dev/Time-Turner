import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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
  AsfCardGame,
  AsfFolderInfo,
  HoursStore,
  PageId,
} from './types';
import {
  buildHoursCsv,
  buildSamplePreviewData,
  createDefaultSettings,
  createEmptyHoursStore,
  evaluateSchedule,
  hasPlaceholderName,
  makeEvent,
  todayKey,
} from './lib/defaults';
import {
  asfRequest,
  detectAsf,
  downloadAsf,
  errText,
  findExistingAsf,
  findSteamLogin,
  isEngineRunning,
  isTauriEnv,
  listenAppQuitting,
  listenTrayActions,
  loadHours,
  loadSettings,
  lookupSteamGames,
  notifyUser,
  quitDesktopApp,
  readAsfLogTail,
  saveHours,
  saveSettings,
  saveTextWithDialog,
  sendAsfStdin,
  startAsf,
  stopAsf,
} from './lib/bridge';
import { SignInMethod, loadConfigFolder, prepareConfigForStart, saveConfigFiles } from './lib/config';
import { HourPlanField, editHourPlan, formatPlanHours, getHourPlan } from './lib/hourPlan';
import {
  activeGameIds,
  combineWithCards,
  evaluateRunGate,
  parseOwnsReply,
  playbackKey,
} from './lib/playback';
import { avatarUrl, deriveSignIn, explainLogs, linesSince } from './lib/signin';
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

/** What Time Turner last told ArchiSteamFarm to run. */
interface PlaybackState {
  key: string;
  phase: 'none' | 'scanning' | 'cards' | 'games' | 'paused';
  phaseSince: number;
  /** Last moment ArchiSteamFarm was seen farming cards */
  lastFarmingAt: number;
  cardQueue: AsfCardGame[];
}

const IDLE_PLAYBACK: PlaybackState = {
  key: '',
  phase: 'none',
  phaseSince: 0,
  lastFarmingAt: 0,
  cardQueue: [],
};

const MINUTE = 60_000;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const isTypedPrompt = (type: number) => [1, 3, 5, 7, 8].includes(type);

export function App() {
  const [settings, setSettingsState] = useState<AppSettings>(createDefaultSettings);
  const [hours, setHoursState] = useState<HoursStore>(createEmptyHoursStore);
  const [hydrated, setHydrated] = useState(false);

  const [page, setPage] = useState<PageId>('now');
  const [asfInfo, setAsfInfo] = useState<AsfFolderInfo | null>(null);
  const [configProblems, setConfigProblems] = useState<string[]>([]);
  const [bot, setBot] = useState<AsfBotSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [engineRunning, setEngineRunning] = useState(false);
  const [engineError, setEngineError] = useState('');
  const [waitingForPhone, setWaitingForPhone] = useState(false);
  const [pausedByUser, setPausedByUser] = useState(false);
  const [runningIds, setRunningIds] = useState<number[]>([]);
  const [starting, setStartingState] = useState(false);
  const [scanningCards, setScanningCards] = useState(false);
  const [cardQueue, setCardQueue] = useState<AsfCardGame[]>([]);
  const [lookingUpNames, setLookingUpNames] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [logsSince, setLogsSince] = useState<Date | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<number | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [wizardDismissed, setWizardDismissed] = useState(false);
  const [splashMinDone, setSplashMinDone] = useState(false);
  const [splashRemoved, setSplashRemoved] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const backupBeforePreview = useRef<{ settings: AppSettings; hours: HoursStore } | null>(null);
  const contentScrollRef = useRef<HTMLElement | null>(null);

  // Mirrors of state for code that runs from timers and must always see the newest value
  const settingsRef = useRef(settings);
  const hoursRef = useRef(hours);
  const botRef = useRef(bot);
  const connectedRef = useRef(connected);
  const pausedRef = useRef(pausedByUser);
  const previewRef = useRef(previewMode);
  const runningIdsRef = useRef<number[]>([]);
  const playbackRef = useRef<PlaybackState>(IDLE_PLAYBACK);

  const engineWantedRef = useRef(false);
  const engineBusyRef = useRef(false);
  const playbackBusyRef = useRef(false);
  const startingRef = useRef(false);
  const authBusyRef = useRef(false);
  const missedPollsRef = useRef(0);
  const autoRestartsRef = useRef<number[]>([]);
  const snapshotAtRef = useRef(0);
  const lastSendAtRef = useRef(0);
  const signInMethodRef = useRef<SignInMethod | null>(null);
  const phoneAnswerRef = useRef<'Y' | 'N'>('Y');
  const nudgedBotRef = useRef(false);
  const wasLoggedOnRef = useRef(false);
  const lastAuthPromptRef = useRef(0);
  const lastGateRef = useRef<boolean | null>(null);
  const checkedOwnershipRef = useRef('');
  const nameLookupRef = useRef<Map<number, number>>(new Map());
  const detailsLoadedRef = useRef<Set<number>>(new Set());

  const setSettings = useCallback((next: AppSettings | ((prev: AppSettings) => AppSettings)) => {
    settingsRef.current = typeof next === 'function' ? next(settingsRef.current) : next;
    setSettingsState(settingsRef.current);
  }, []);
  const setHours = useCallback((next: HoursStore | ((prev: HoursStore) => HoursStore)) => {
    hoursRef.current = typeof next === 'function' ? next(hoursRef.current) : next;
    setHoursState(hoursRef.current);
  }, []);
  const setPaused = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPausedByUser(value);
  }, []);
  /** True from pressing Start until games really run, or until it is clear that they will not. */
  const setStarting = useCallback((value: boolean) => {
    startingRef.current = value;
    setStartingState(value);
  }, []);
  const setPlaying = useCallback((ids: number[]) => {
    if (ids.join() === runningIdsRef.current.join()) return;
    runningIdsRef.current = ids;
    setRunningIds(ids);
  }, []);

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
      }, level === 'error' ? 8000 : 4200);
    },
    []
  );

  const logEvent = useCallback((level: ToastItem['level'], message: string) => {
    setHours((prev) => ({
      ...prev,
      events: [makeEvent(level, message), ...prev.events].slice(0, 120),
    }));
  }, [setHours]);

  const persistHours = useCallback(() => {
    if (!previewRef.current) saveHours(hoursRef.current).catch(() => {});
  }, []);

  /** Calls ArchiSteamFarm and turns every kind of failure into a readable error. */
  const api = useCallback(
    async <T,>(method: 'GET' | 'POST', path: string, body?: unknown, timeoutSeconds?: number): Promise<T | undefined> => {
      const { ipcPort, ipcPassword } = settingsRef.current.account;
      const res = await asfRequest<T>(ipcPort, method, path, body, ipcPassword, timeoutSeconds);
      if (res.status === 401 || res.status === 403) {
        throw new Error('ArchiSteamFarm refused the local control password. Check it in Account → Optional.');
      }
      if (!res.ok || res.data?.Success === false) {
        throw new Error(res.data?.Message || `ArchiSteamFarm answered with error ${res.status}.`);
      }
      return res.data?.Result;
    },
    []
  );

  const botPath = (action: string) =>
    `/Api/Bot/${encodeURIComponent(botRef.current?.BotName || settingsRef.current.account.botName || 'MainAccount')}/${action}`;

  // ── Loading saved data and the existing ArchiSteamFarm files ──────────────────────────────────

  useEffect(() => {
    (async () => {
      const [s, h] = await Promise.all([loadSettings(), loadHours()]);
      let next: AppSettings = { ...s, theme: 'dark', viewMode: 'simple' };
      if (isTauriEnv()) {
        try {
          let loaded = await loadConfigFolder(next.account.asfFolder, next);
          // Nothing in the default folder: maybe ArchiSteamFarm already lives somewhere else on this PC
          if (!next.account.asfFolder && loaded.info.botConfigs.length === 0 && !next.onboardingCompleted) {
            const [elsewhere] = await findExistingAsf().catch(() => []);
            if (elsewhere) {
              next = { ...next, account: { ...next.account, asfFolder: elsewhere } };
              loaded = await loadConfigFolder(elsewhere, next);
            }
          }
          next = loaded.settings;
          setAsfInfo(loaded.info);
          setConfigProblems(loaded.problems);
        } catch {
          // The folder cannot be read; the guide offers to download or choose another one
        }
      }
      setSettings(next);
      setPaused(next.safety.farmingPausedByDefault);
      // "This session" means since Time Turner was opened
      const games: HoursStore['games'] = {};
      for (const [k, v] of Object.entries(h.games)) games[k] = { ...v, sessionSeconds: 0 };
      setHours({ ...h, games });
      setHydrated(true);
    })();
  }, [setSettings, setHours, setPaused]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
  }, []);

  // Persist settings when changed (skip during preview mode so sample data never overwrites real data)
  useEffect(() => {
    if (!hydrated || previewMode) return;
    saveSettings(settings).catch(() => {});
  }, [settings, hydrated, previewMode]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setInterval(persistHours, 15_000);
    return () => clearInterval(timer);
  }, [hydrated, persistHours]);

  const refreshAsfFolder = useCallback(
    async (overrideFolder?: string, forceImport = false) => {
      if (!isTauriEnv()) return;
      try {
        if (overrideFolder !== undefined) {
          setSettings((p) => ({ ...p, account: { ...p.account, asfFolder: overrideFolder } }));
        }
        const loaded = await loadConfigFolder(
          settingsRef.current.account.asfFolder,
          settingsRef.current,
          forceImport
        );
        setAsfInfo(loaded.info);
        setConfigProblems(loaded.problems);
        setSettings(loaded.settings);
        if (loaded.problems.length > 0) {
          pushToast(loaded.problems[0], 'error');
        } else if (loaded.imported.length > 0) {
          const msg = `Loaded ${loaded.imported.join(' and ')} from your ArchiSteamFarm folder.`;
          pushToast(msg, 'success');
          logEvent('info', msg);
        } else if (forceImport) {
          pushToast('No settings files were found in that folder.', 'info');
        }
      } catch (err) {
        pushToast(errText(err, 'Could not read that folder.'), 'error');
      }
    },
    [setSettings, pushToast, logEvent]
  );

  const handleSelectBot = (botName: string) => {
    setSettings((p) => ({ ...p, account: { ...p.account, botName, steamLogin: '', steamPassword: '' } }));
    refreshAsfFolder(undefined, true);
  };

  // ── Real game names for the numbers found in settings files ───────────────────────────────────

  const applyGameDetails = useCallback(
    (details: Array<{ appId: number; name?: string; headerImage?: string; artImage?: string; heroImage?: string; owned?: boolean }>) => {
      const byId = new Map(details.map((d) => [d.appId, d]));
      setSettings((prev) => ({
        ...prev,
        games: prev.games.map((g) => {
          const d = byId.get(g.appId);
          if (!d) return g;
          return {
            ...g,
            name: d.name && hasPlaceholderName(g) ? d.name : g.name,
            headerImage: d.headerImage || g.headerImage,
            artImage: d.artImage || g.artImage,
            heroImage: d.heroImage || g.heroImage,
            owned: d.owned ?? g.owned,
          };
        }),
      }));
    },
    [setSettings]
  );

  // Names and artwork are refreshed once per launch, because Steam moves its pictures from time to time
  const unnamedCount = settings.games.filter(hasPlaceholderName).length;
  const gameIdsKey = settings.games.map((g) => g.appId).join(',');
  useEffect(() => {
    if (!hydrated || previewMode || !gameIdsKey) return;
    let cancelled = false;
    const run = async () => {
      const now = Date.now();
      const ids = gameIdsKey
        .split(',')
        .map(Number)
        .filter((id) => !detailsLoadedRef.current.has(id))
        .filter((id) => now - (nameLookupRef.current.get(id) || 0) > MINUTE);
      if (ids.length === 0) return;
      ids.forEach((id) => nameLookupRef.current.set(id, now));
      setLookingUpNames(true);
      const found = await lookupSteamGames(ids).catch(() => []);
      setLookingUpNames(false);
      found.filter((d) => d.artImage).forEach((d) => detailsLoadedRef.current.add(d.appId));
      if (found.length > 0) applyGameDetails(found);
    };
    run();
    // Keep trying quietly, for example when the PC was offline at first
    const timer = setInterval(() => !cancelled && run(), 75_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [hydrated, previewMode, gameIdsKey, applyGameDetails]);

  /** Asks the signed-in account which of the listed games are in its library. */
  const checkOwnership = useCallback(async () => {
    const snap = botRef.current;
    const ids = settingsRef.current.games.map((g) => g.appId);
    const key = `${snap?.s_SteamID}:${ids.join(',')}`;
    if (!snap || ids.length === 0 || checkedOwnershipRef.current === key) return;
    checkedOwnershipRef.current = key;
    try {
      const reply = await api<string>(
        'POST',
        '/Api/Command',
        { Command: `owns ${snap.BotName} ${ids.map((id) => `app/${id}`).join(',')}` },
        30
      );
      applyGameDetails(parseOwnsReply(reply || ''));
    } catch {
      checkedOwnershipRef.current = '';
    }
  }, [api, applyGameDetails]);

  // ── Running games ─────────────────────────────────────────────────────────────────────────────

  const sendPlay = useCallback(
    async (botName: string, ids: number[]) => {
      const reply = await api<string>('POST', '/Api/Command', { Command: `play ${botName} ${ids.join(',')}` }, 60);
      // The command itself always "succeeds"; make sure the account was really able to take it
      if (reply && /not connected|isn't connected/i.test(reply)) throw new Error(reply);
    },
    [api]
  );

  const stopAllGames = useCallback(
    async (snap: AsfBotSnapshot) => {
      const idle = snap.BotConfig?.GamesPlayedWhileIdle;
      if (Array.isArray(idle) && idle.length > 0) {
        // A lasting pause would go straight back to the games listed in the settings file.
        // Only a temporary pause makes ArchiSteamFarm play nothing at all.
        await api('POST', botPath('Resume'), undefined, 60);
        await api('POST', botPath('Pause'), { Permanent: false, ResumeInSeconds: 0 }, 60);
      } else {
        // Answers with an error when already paused, which is fine
        await api('POST', botPath('Pause'), { Permanent: true, ResumeInSeconds: 0 }, 60).catch(() => {});
        await api('POST', '/Api/Command', { Command: `reset ${snap.BotName}` }, 60);
      }
    },
    [api]
  );

  /**
   * Compares what should be running with what ArchiSteamFarm was last told, and sends instructions only
   * when they differ. Called after every status check, so it also recovers after reconnects.
   */
  const syncPlayback = useCallback(async () => {
    const snap = botRef.current;
    if (previewRef.current || playbackBusyRef.current || engineBusyRef.current) return;

    if (!connectedRef.current || !snap || !snap.IsConnectedAndLoggedOn || snap.RequiredInput !== 0) {
      playbackRef.current = { ...IDLE_PLAYBACK, cardQueue: playbackRef.current.cardQueue };
      setScanningCards(false);
      setPlaying([]);
      return;
    }
    if (snap.IsPlayingPossible === false) {
      // The user is playing on another device. Start over once the account is free again.
      playbackRef.current = { ...IDLE_PLAYBACK, cardQueue: playbackRef.current.cardQueue };
      setScanningCards(false);
      setPlaying([]);
      return;
    }

    playbackBusyRef.current = true;
    try {
      const s = settingsRef.current;
      const paused = pausedRef.current || !evaluateRunGate(s, hoursRef.current).allowed;
      const key = playbackKey(s, paused);
      const ids = activeGameIds(s);
      const farmer = snap.CardsFarmer;
      const farming = Boolean(farmer?.NowFarming);
      const now = Date.now();
      let st = playbackRef.current;
      const enter = (phase: PlaybackState['phase'], queue = st.cardQueue) => {
        st = { key, phase, phaseSince: Date.now(), lastFarmingAt: 0, cardQueue: queue };
        playbackRef.current = st;
        setCardQueue(queue);
      };
      const resumeCards = () => api('POST', botPath('Resume'), undefined, 90);

      if (paused) {
        if (st.key !== key || (farmer && !farmer.Paused && now - st.phaseSince > 20_000)) {
          await stopAllGames(snap);
          enter('paused');
        }
        setPlaying([]);
        return;
      }

      const wantsScan = s.mode === 'both' && s.runCardsAndGamesTogether;
      const wantsCardsFirst = s.mode === 'both' && !s.runCardsAndGamesTogether;

      if (st.key !== key) {
        const cardsKnown = st.key.startsWith('together:') && st.phase === 'games';
        if (s.mode === 'chosen' || (wantsScan && cardsKnown)) {
          // Only the list of games changed: no need to look for cards again
          const list = wantsScan ? combineWithCards(ids, st.cardQueue) : ids;
          if (list.length > 0) await sendPlay(snap.BotName, list);
          else await stopAllGames(snap);
          const since = st.phaseSince;
          enter('games', wantsScan ? st.cardQueue : []);
          if (cardsKnown) st.phaseSince = since;
        } else if (wantsCardsFirst && st.key.startsWith('cards-first:') && st.phase === 'games') {
          const since = st.phaseSince;
          if (ids.length > 0) await sendPlay(snap.BotName, ids);
          else await stopAllGames(snap);
          enter('games', []);
          st.phaseSince = since;
        } else if (wantsCardsFirst && st.phase === 'cards' && st.key.startsWith('cards-first:')) {
          playbackRef.current = st = { ...st, key };
        } else {
          await resumeCards();
          enter(wantsScan ? 'scanning' : 'cards', []);
        }
      } else if (st.phase === 'scanning') {
        const queue = farmer?.GamesToFarm || [];
        const waited = now - st.phaseSince;
        if (farming || waited > 90_000 || (waited > 45_000 && queue.length === 0)) {
          const list = combineWithCards(ids, queue);
          if (list.length > 0) await sendPlay(snap.BotName, list);
          else await stopAllGames(snap);
          enter('games', queue);
        }
      } else if (st.phase === 'cards') {
        if (farming) st.lastFarmingAt = now;
        const quietSince = Math.max(st.phaseSince, st.lastFarmingAt);
        const queueEmpty = (farmer?.GamesToFarm || []).length === 0;
        if (wantsCardsFirst && !farming && queueEmpty && now - quietSince > 90_000 && ids.length > 0) {
          await sendPlay(snap.BotName, ids);
          enter('games', []);
          logEvent('info', 'No trading cards left to collect. Running your chosen games now.');
        }
      } else if (
        (wantsScan && now - st.phaseSince > 60 * MINUTE) ||
        (wantsCardsFirst && now - st.phaseSince > 8 * 60 * MINUTE)
      ) {
        // Look again: cards were collected, or new games were bought
        await resumeCards();
        enter(wantsScan ? 'scanning' : 'cards', []);
      }

      if (st.phase === 'games') {
        setPlaying(wantsScan ? combineWithCards(ids, st.cardQueue) : ids);
      } else {
        setPlaying((botRef.current?.CardsFarmer?.CurrentGamesFarming || []).map((g) => g.AppID));
      }
    } catch (err) {
      // Forget the state so the next status check tries again
      if (playbackRef.current.key !== '') {
        logEvent('warn', errText(err, 'ArchiSteamFarm did not accept the change. Trying again.'));
      }
      playbackRef.current = { ...IDLE_PLAYBACK };
      setPlaying([]);
    } finally {
      playbackBusyRef.current = false;
      setScanningCards(playbackRef.current.phase === 'scanning');
    }
  }, [api, sendPlay, stopAllGames, setPlaying, logEvent]);

  // Apply changes to games, mode or schedule right away instead of waiting for the next status check
  const wantedKey = playbackKey(settings, pausedByUser || !evaluateRunGate(settings, hours).allowed);
  useEffect(() => {
    if (hydrated) syncPlayback();
  }, [hydrated, wantedKey, syncPlayback]);

  // ── Starting and stopping the engine ──────────────────────────────────────────────────────────

  const resetConnection = useCallback(() => {
    connectedRef.current = false;
    botRef.current = null;
    wasLoggedOnRef.current = false;
    playbackRef.current = IDLE_PLAYBACK;
    missedPollsRef.current = 0;
    nudgedBotRef.current = false;
    setConnected(false);
    setBot(null);
    setPlaying([]);
    setWaitingForPhone(false);
  }, [setPlaying]);

  const stopEngine = useCallback(async () => {
    engineWantedRef.current = false;
    const { ipcPort, ipcPassword } = settingsRef.current.account;
    await stopAsf(ipcPort, ipcPassword);
    setEngineRunning(false);
    resetConnection();
  }, [resetConnection]);

  /**
   * Starts the engine. Without a method the existing files are used exactly as they are; with a method
   * the user is signing in anew. Returns whether the engine is running afterwards.
   */
  const handleStartAsf = async (method?: SignInMethod): Promise<boolean> => {
    if (engineBusyRef.current) return false;
    engineBusyRef.current = true;
    try {
      const info = await detectAsf(settingsRef.current.account.asfFolder);
      setAsfInfo(info);
      const alreadyRunning = connectedRef.current || info.processRunning;
      if (alreadyRunning && !method) {
        setEngineError('');
        engineWantedRef.current = info.processRunning;
        if (botRef.current && !botRef.current.KeepRunning) await api('POST', botPath('Start'));
        return true;
      }
      if (!info.installed) {
        pushToast('ArchiSteamFarm is not installed yet. Download it first.', 'warn');
        return false;
      }
      if (alreadyRunning) await stopEngine();

      const prepared = await prepareConfigForStart(settingsRef.current, info, method);
      setSettings(prepared.settings);
      if (prepared.changed.length > 0) {
        logEvent('info', `Updated ${prepared.changed.join(' and ')} for sign-in (backup kept).`);
      }

      resetConnection();
      setEngineError('');
      setLogs([]);
      setLogsSince(new Date());
      signInMethodRef.current = method ?? null;
      phoneAnswerRef.current = 'Y';
      autoRestartsRef.current = [];
      checkedOwnershipRef.current = '';
      await startAsf(settingsRef.current.account.asfFolder, true);
      engineWantedRef.current = true;
      setEngineRunning(true);
      setAsfInfo(await detectAsf(settingsRef.current.account.asfFolder));
      logEvent('info', 'Started ArchiSteamFarm.');
      return true;
    } catch (err) {
      const msg = errText(err, 'Could not start ArchiSteamFarm.');
      setEngineError(msg);
      pushToast(msg, 'error');
      logEvent('error', msg);
      return false;
    } finally {
      engineBusyRef.current = false;
    }
  };

  const handleStopEngine = async () => {
    if (engineBusyRef.current) return;
    engineBusyRef.current = true;
    setStarting(false);
    setScanningCards(false);
    try {
      await stopEngine();
      setEngineError('');
      persistHours();
      logEvent('info', 'Disconnected from Steam and stopped ArchiSteamFarm.');
      pushToast('Disconnected from Steam.', 'info');
    } catch (err) {
      pushToast(errText(err, 'Could not stop ArchiSteamFarm.'), 'error');
    } finally {
      engineBusyRef.current = false;
    }
  };

  /** The engine is gone although it should be running: restart it, or explain why it stopped. */
  const handleEngineLost = useCallback(async () => {
    if (engineBusyRef.current) return;
    engineBusyRef.current = true;
    try {
      const s = settingsRef.current;
      setEngineRunning(false);
      resetConnection();
      const now = Date.now();
      autoRestartsRef.current = autoRestartsRef.current.filter((t) => now - t < 10 * MINUTE);
      if (s.errors.autoRestartOnCrash && autoRestartsRef.current.length < 3) {
        autoRestartsRef.current.push(now);
        await startAsf(s.account.asfFolder, false);
        setEngineRunning(true);
        logEvent('warn', 'ArchiSteamFarm stopped (for example after updating itself). Started it again.');
        return;
      }
      engineWantedRef.current = false;
      const tail = await readAsfLogTail(s.account.asfFolder).catch(() => []);
      setLogs(tail);
      const reason = explainLogs(tail.slice(-25)) || 'ArchiSteamFarm stopped unexpectedly. Technical view shows its log.';
      setEngineError(reason);
      logEvent('error', reason);
      if (s.errors.notifyOnError) notifyUser('Time Turner: ArchiSteamFarm stopped', reason);
    } catch (err) {
      engineWantedRef.current = false;
      setEngineError(errText(err, 'ArchiSteamFarm could not be restarted.'));
    } finally {
      engineBusyRef.current = false;
    }
  }, [resetConnection, logEvent]);

  // ── Signing in ────────────────────────────────────────────────────────────────────────────────

  /**
   * Answers one Steam question. ArchiSteamFarm reads answers line by line, so a second answer to the
   * same question would be taken as the answer to the next one. Each send therefore waits for a status
   * that is newer than the previous send and checks that the question is still open.
   */
  const sendAuthInput = useCallback(
    async (type: number, value: string): Promise<boolean> => {
      if (authBusyRef.current) return false;
      authBusyRef.current = true;
      try {
        for (let i = 0; i < 25 && snapshotAtRef.current < lastSendAtRef.current + 700; i++) await sleep(200);
        const snap = botRef.current;
        if (!snap) return false;
        const cancelsQr = type === 8 && Boolean(snap.QrChallengeURL);
        if (snap.RequiredInput !== type && !cancelsQr) return false;

        if (type === 1) {
          setSettings((p) => ({ ...p, account: { ...p.account, steamLogin: value } }));
        }
        setLogsSince(new Date());
        lastSendAtRef.current = Date.now();

        if (isTypedPrompt(type) && !cancelsQr && snap.KeepRunning && (await sendAsfStdin(value))) {
          if (type === 7) setWaitingForPhone(value === 'Y');
          return true;
        }
        await api('POST', botPath('Input'), { Type: type, Value: value });
        if (!snap.KeepRunning) {
          // Hidden prompts (password, PIN) cannot be typed into a background process: ArchiSteamFarm gives
          // up on them, keeps the answer sent above, and uses it when started again.
          if (type !== 8) await api('POST', botPath('Input'), { Type: 8, Value: 'N' });
          await api('POST', botPath('Start'));
        }
        return true;
      } catch (err) {
        pushToast(errText(err, 'Could not send that to Steam.'), 'error');
        return false;
      } finally {
        authBusyRef.current = false;
      }
    },
    [api, pushToast, setSettings]
  );

  /** Questions the user has already answered by how they chose to sign in. */
  const answerAutomatically = useCallback(
    async (snap: AsfBotSnapshot) => {
      if (!snap.KeepRunning || snap.QrChallengeURL) return;
      if (snap.RequiredInput === 8) {
        const { steamLogin, steamPassword } = settingsRef.current.account;
        const method = signInMethodRef.current ?? (steamLogin && steamPassword ? 'password' : 'phone');
        await sendAuthInput(8, method === 'phone' ? 'Y' : 'N');
      } else if (snap.RequiredInput === 7) {
        await sendAuthInput(7, phoneAnswerRef.current);
      }
    },
    [sendAuthInput]
  );

  /** Phone approval did not arrive: start the sign-in over and ask for a code instead. */
  const handleUseCodeInstead = async () => {
    phoneAnswerRef.current = 'N';
    setWaitingForPhone(false);
    try {
      await api('POST', botPath('Stop'), undefined, 20);
      await api('POST', botPath('Input'), { Type: 8, Value: 'N' });
      await api('POST', botPath('Start'));
    } catch (err) {
      pushToast(errText(err, 'Could not switch to a code.'), 'error');
    }
  };

  const onSignedIn = useCallback(
    async (snap: AsfBotSnapshot) => {
      const steamId = snap.s_SteamID || '';
      const previous = settingsRef.current.linkedAccount;
      const nickname = snap.Nickname || (previous?.steamId === steamId ? previous.nickname : '');
      setWaitingForPhone(false);
      setSettings((p) => ({
        ...p,
        linkedAccount: {
          steamId,
          nickname,
          avatarHash: snap.AvatarHash || '',
          lastConnectedAt: new Date().toISOString(),
        },
      }));
      const who = nickname || settingsRef.current.account.steamLogin || steamId;
      logEvent('success', `Connected to Steam as ${who}.`);
      pushToast(`Connected to Steam as ${who}.`, 'success');
      if (!settingsRef.current.account.steamLogin && steamId) {
        const login = await findSteamLogin(steamId).catch(() => null);
        if (login) setSettings((p) => ({ ...p, account: { ...p.account, steamLogin: login } }));
      }
    },
    [setSettings, logEvent, pushToast]
  );

  // ── Status check ──────────────────────────────────────────────────────────────────────────────

  const refreshLogs = useCallback(async () => {
    if (previewRef.current || !isTauriEnv()) return;
    try {
      if (connectedRef.current) {
        const res = await api<{ Content?: string[] }>('GET', '/Api/NLog/File?count=120');
        if (res?.Content) setLogs(res.Content);
      } else {
        setLogs(await readAsfLogTail(settingsRef.current.account.asfFolder));
      }
    } catch {
      // Not available right now; keep what is on screen
    }
  }, [api]);

  const poll = useCallback(async () => {
    if (engineBusyRef.current) return;
    const s = settingsRef.current;
    const startedAt = Date.now();
    let bots: Record<string, AsfBotSnapshot> | null = null;
    try {
      bots = (await api<Record<string, AsfBotSnapshot>>('GET', '/Api/Bot/ASF')) || {};
    } catch (err) {
      if (err instanceof Error && err.message.includes('control password')) setEngineError(err.message);
    }
    if (engineBusyRef.current || previewRef.current) return;

    if (!bots) {
      const running = await isEngineRunning().catch(() => false);
      setEngineRunning(running);
      missedPollsRef.current += 1;
      if (!running && engineWantedRef.current) {
        await handleEngineLost();
      } else if (missedPollsRef.current >= 2 && connectedRef.current) {
        resetConnection();
      }
      return;
    }

    const wanted = (s.account.botName || '').toLowerCase();
    const snap =
      Object.entries(bots).find(([name]) => name.toLowerCase() === wanted)?.[1] ||
      Object.values(bots)[0] ||
      null;
    missedPollsRef.current = 0;
    snapshotAtRef.current = startedAt;
    connectedRef.current = true;
    botRef.current = snap;
    setConnected(true);
    setEngineRunning(true);
    setEngineError('');
    setBot(snap);
    if (!snap) return;

    const loggedOn = snap.IsConnectedAndLoggedOn && snap.RequiredInput === 0;
    if (loggedOn) {
      if (!wasLoggedOnRef.current) {
        wasLoggedOnRef.current = true;
        await onSignedIn(snap);
      } else if (snap.Nickname && snap.Nickname !== settingsRef.current.linkedAccount?.nickname) {
        // Steam sends the nickname a moment after signing in
        setSettings((p) =>
          p.linkedAccount
            ? { ...p, linkedAccount: { ...p.linkedAccount, nickname: snap.Nickname || '', avatarHash: snap.AvatarHash || '' } }
            : p
        );
      }
      checkOwnership();
    } else {
      if (wasLoggedOnRef.current) {
        wasLoggedOnRef.current = false;
        logEvent('warn', 'Lost the connection to Steam. Reconnecting…');
        if (s.errors.notifyOnError) notifyUser('Time Turner', 'Lost the connection to Steam. Reconnecting…');
      }
      // Accounts not marked "Enabled" in their file wait for someone to start them
      if (!snap.KeepRunning && snap.RequiredInput === 0 && !nudgedBotRef.current && snap.BotConfig?.Enabled === false) {
        nudgedBotRef.current = true;
        await api('POST', botPath('Start')).catch(() => {});
      }
      await answerAutomatically(snap);
    }

    // Prompts answered automatically need no pop-up, except the one that needs the phone
    if (snap.RequiredInput !== lastAuthPromptRef.current) {
      lastAuthPromptRef.current = snap.RequiredInput;
      if (snap.RequiredInput !== 0 && snap.RequiredInput !== 8) {
        logEvent('warn', 'Steam asked to confirm the sign-in.');
        if (s.errors.notifyOnSteamGuard) {
          notifyUser('Time Turner: Steam needs you', 'Open Time Turner or your Steam phone app to finish signing in.');
        }
      }
    }

    const sched = evaluateSchedule(s.schedule);
    if (lastGateRef.current !== null && lastGateRef.current !== sched.allowed) {
      logEvent(sched.allowed ? 'success' : 'warn', sched.allowed ? 'Active hours started.' : 'Quiet hours started. Games paused.');
      if (s.errors.notifyOnScheduleChange) {
        notifyUser(sched.allowed ? 'Time Turner resumed' : 'Time Turner paused', sched.reason);
      }
    }
    lastGateRef.current = sched.allowed;

    syncPlayback();
  }, [api, handleEngineLost, resetConnection, onSignedIn, checkOwnership, answerAutomatically, syncPlayback, logEvent, setSettings]);

  const settled = connected && Boolean(bot?.IsConnectedAndLoggedOn) && bot?.RequiredInput === 0;
  useEffect(() => {
    if (!hydrated || !isTauriEnv() || previewMode) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    // One check at a time: the next is scheduled only after the previous one finished
    const loop = async () => {
      await poll();
      await refreshLogs();
      if (!stopped) timer = setTimeout(loop, settled ? 5000 : 1500);
    };
    loop();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [hydrated, previewMode, settled, poll, refreshLogs]);

  // ── Hour counting and limits ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!hydrated) return;
    let last = Date.now();

    const tick = setInterval(() => {
      // Measure real elapsed time: Windows slows timers down while the window is hidden.
      // Longer gaps mean the PC was asleep, and nothing was running then.
      const now = Date.now();
      const elapsed = now - last;
      last = now;
      if (elapsed <= 0 || elapsed > 2 * MINUTE) return;
      const seconds = elapsed / 1000;

      const s = settingsRef.current;
      const active = s.games.filter((g) => g.enabled && !g.limitReached);
      const running = previewRef.current
        ? pausedRef.current ? [] : active
        : active.filter((g) => runningIdsRef.current.includes(g.appId));
      if (running.length === 0) return;

      const today = todayKey();
      const nowIso = new Date().toISOString();
      const games = { ...hoursRef.current.games };
      const hit = new Set<number>();
      for (const g of running) {
        const key = String(g.appId);
        const old = games[key];
        const total = (old?.totalSeconds || 0) + seconds;
        games[key] = {
          appId: g.appId,
          name: g.name,
          headerImage: g.headerImage,
          sessionSeconds: (old?.sessionSeconds || 0) + seconds,
          dailySeconds: { ...old?.dailySeconds, [today]: (old?.dailySeconds?.[today] || 0) + seconds },
          totalSeconds: total,
          lastRunAt: nowIso,
        };
        const { remaining } = getHourPlan(g, total);
        if (remaining != null && remaining <= 0) hit.add(g.appId);
      }
      setHours((prev) => ({ ...prev, games }));
      if (hit.size === 0) return;

      const names = running.filter((g) => hit.has(g.appId)).map((g) => {
          const { target } = getHourPlan(g, games[String(g.appId)].totalSeconds);
          return `${g.name} (${formatPlanHours(target ?? g.hourLimit ?? 0)}h)`;
        }).join(', ');
      setSettings((prev) => ({
        ...prev,
        games: prev.games.map((g) =>
          hit.has(g.appId) ? { ...g, enabled: false, limitReached: true, limitReachedAt: nowIso } : g
        ),
      }));
      if (s.stopAllOnAnyLimit) setPaused(true);
      const msg = s.stopAllOnAnyLimit
        ? `${names} reached its hour limit. Paused all games.`
        : `${names} reached its hour limit and stopped. Other games keep running.`;
      logEvent('warn', msg);
      pushToast(msg, 'warn');
      persistHours();
      if (s.errors.notifyOnLimitHit && !previewRef.current) notifyUser('Time Turner: Hour limit reached', msg);
    }, 1000);

    return () => clearInterval(tick);
  }, [hydrated, setHours, setSettings, setPaused, logEvent, pushToast, persistHours]);

  // ── User actions ──────────────────────────────────────────────────────────────────────────────

  const handleTogglePreview = () => {
    if (!previewMode) {
      backupBeforePreview.current = { settings: settingsRef.current, hours: hoursRef.current };
      persistHours();
      const sample = buildSamplePreviewData();
      previewRef.current = true;
      setPreviewMode(true);
      setSettings((prev) => ({ ...prev, mode: 'chosen', games: sample.games }));
      setHours(sample.hours);
      setBot(sample.bot);
      setLogs(sample.logs);
      setPaused(false);
      pushToast('Showing sample hours. Your own data is left alone.', 'info');
    } else {
      if (backupBeforePreview.current) {
        setSettings(backupBeforePreview.current.settings);
        setHours(backupBeforePreview.current.hours);
        backupBeforePreview.current = null;
      }
      previewRef.current = false;
      setPreviewMode(false);
      setBot(null);
      setLogs([]);
      setPaused(settingsRef.current.safety.farmingPausedByDefault);
      pushToast('Exited sample preview.', 'info');
    }
  };

  const handleStartOrResume = async () => {
    // One press is enough: pressing again would throw away the card check and begin it from zero
    if (startingRef.current) return;
    const wasPaused = pausedRef.current;
    setPaused(false);
    if (previewMode) {
      pushToast('Resumed all sample games.', 'success');
      return;
    }
    if (!settingsRef.current.linkedAccount && !connectedRef.current && !asfInfo?.botConfigs.length) {
      setShowWizard(true);
      return;
    }
    setStarting(true);
    if (!connectedRef.current || (botRef.current && !botRef.current.KeepRunning)) {
      if (await handleStartAsf()) {
        pushToast('Connecting to Steam. Your games start as soon as you are signed in.', 'info');
      } else {
        setStarting(false);
      }
      return;
    }
    // A card check that is already going on leads to the same result, so let it finish
    if (!wasPaused && playbackRef.current.phase === 'scanning') return;
    // Instructions sent by a status check may still be on their way
    for (let i = 0; i < 100 && playbackBusyRef.current; i++) await sleep(200);
    if (!startingRef.current) return; // paused or disconnected in the meantime
    // Send the instructions again even if nothing changed, in case Steam lost them
    playbackRef.current = { ...IDLE_PLAYBACK };
    await syncPlayback();
    if (startingRef.current && playbackRef.current.phase === 'games' && runningIdsRef.current.length === 0) {
      setStarting(false);
      pushToast('Nothing to start. Add a game or switch one on first.', 'warn');
    }
  };

  const handlePauseAll = async () => {
    setStarting(false);
    setPaused(true);
    if (!previewMode) await syncPlayback();
    persistHours();
    logEvent('info', 'Paused all games.');
    pushToast('All games paused.', 'info');
  };

  // Tray menu: registered once, always calling the newest version of the handlers
  const trayHandlers = useRef({ resume: handleStartOrResume, pause: handlePauseAll });
  trayHandlers.current = { resume: handleStartOrResume, pause: handlePauseAll };
  useEffect(() => {
    const pending = [
      listenTrayActions((action) => {
        if (action === 'resume') trayHandlers.current.resume();
        else if (action === 'pause') trayHandlers.current.pause();
      }),
      listenAppQuitting(() => {
        engineWantedRef.current = false;
        engineBusyRef.current = true; // no more status checks or restarts while closing
        persistHours();
      }),
    ];
    return () => {
      pending.forEach((p) => p.then((unlisten) => unlisten?.()));
    };
  }, [persistHours]);

  const updateGame = (appId: number, change: (g: AppSettings['games'][number]) => AppSettings['games'][number]) =>
    setSettings((prev) => ({ ...prev, games: prev.games.map((g) => (g.appId === appId ? change(g) : g)) }));

  const handleAddGame = (appId: number, name: string, headerImage: string) => {
    if (settingsRef.current.games.some((g) => g.appId === appId)) {
      pushToast(`${name} is already in your list.`, 'info');
      return;
    }
    setSettings((prev) => ({
      ...prev,
      games: [...prev.games, { appId, name, headerImage, enabled: true, hourLimit: null, limitReached: false }],
    }));
    logEvent('success', `Added ${name} (#${appId}).`);
    pushToast(`Added ${name}.`, 'success');
  };

  const handleRemoveGame = (appId: number) => {
    const target = settingsRef.current.games.find((g) => g.appId === appId);
    setSettings((prev) => ({ ...prev, games: prev.games.filter((g) => g.appId !== appId) }));
    if (target) {
      logEvent('info', `Removed ${target.name}.`);
      pushToast(`Removed ${target.name}.`, 'info');
    }
  };

  const loggedSeconds = (appId: number) => hoursRef.current.games[String(appId)]?.totalSeconds || 0;

  /** Runs the same number of hours again, on top of what was already logged. */
  const handleResetGameLimit = (appId: number) => {
    const limitFromHours = loggedSeconds(appId) / 3600;
    updateGame(appId, (g) => ({ ...g, hourLimit: g.hourLimit || null, limitFromHours, enabled: true, limitReached: false, limitReachedAt: undefined }));
    pushToast('Running the same hours again.', 'success');
  };

  const handleToggleGame = (appId: number) => {
    const game = settingsRef.current.games.find((g) => g.appId === appId);
    if (!game) return;
    if (game.limitReached) {
      handleResetGameLimit(appId);
      return;
    }
    updateGame(appId, (g) => ({ ...g, enabled: !g.enabled }));
    logEvent('info', `${game.enabled ? 'Paused' : 'Started'} ${game.name}.`);
    pushToast(`${game.name} ${game.enabled ? 'paused' : 'active'}.`, 'info');
  };

  const handleEditHourPlan = (appId: number, field: HourPlanField, value: number | null) => {
    const game = settingsRef.current.games.find((g) => g.appId === appId);
    if (!game) return;
    const next = editHourPlan(game, loggedSeconds(appId), field, value);
    updateGame(appId, () => next);
    if (next.limitReached && !game.limitReached) {
      pushToast(`${game.name} has already reached that target, so it is stopped.`, 'warn');
    }
  };

  const handleResetGameHours = (appId: number) => {
    const logged = loggedSeconds(appId) / 3600;
    setHours((prev) => {
      const stat = prev.games[String(appId)];
      if (!stat) return prev;
      const cleared = {
        ...stat,
        sessionSeconds: 0,
        totalSeconds: 0,
        dailySeconds: { ...stat.dailySeconds, [todayKey()]: 0 },
      };
      return { ...prev, games: { ...prev.games, [String(appId)]: cleared } };
    });
    persistHours();
    updateGame(appId, (g) =>
      g.startHours != null
        ? // Only Time Turner's own log is cleared: the hours on Steam and the target stay the same
          { ...g, startHours: g.startHours + logged, limitFromHours: (g.limitFromHours ?? 0) - logged }
        : { ...g, limitFromHours: undefined, enabled: g.enabled || g.limitReached, limitReached: false }
    );
    pushToast('Logged hours reset for that game.', 'info');
  };

  const handleResetSessionAll = () => {
    setHours((prev) => {
      const games: HoursStore['games'] = {};
      for (const [k, v] of Object.entries(prev.games)) games[k] = { ...v, sessionSeconds: 0 };
      return { ...prev, games };
    });
    persistHours();
    pushToast('Session timers reset to zero.', 'info');
  };

  const handleExportCsv = async () => {
    const csv = buildHoursCsv(settings, hours);
    const fileName = `Time-Turner-Hours-${todayKey()}.csv`;
    try {
      if (await saveTextWithDialog(fileName, csv, 'Spreadsheet (CSV)', 'csv')) {
        pushToast(`Saved ${fileName}.`, 'success');
        logEvent('success', `Exported logged hours to ${fileName}.`);
      }
    } catch (err) {
      pushToast(errText(err, 'Could not save the spreadsheet.'), 'error');
    }
  };

  const handleDownloadAsf = async (): Promise<boolean> => {
    const wasRunning = engineWantedRef.current;
    try {
      if (connectedRef.current || engineRunning) await stopEngine();
      const msg = await downloadAsf(settingsRef.current.account.asfFolder);
      pushToast(msg, 'success');
      logEvent('success', msg);
      await refreshAsfFolder();
      if (wasRunning) await handleStartAsf();
      return true;
    } catch (err) {
      const msg = errText(err, 'Download failed.');
      pushToast(msg, 'error');
      logEvent('error', msg);
      return false;
    }
  };

  const handleSaveJson = async () => {
    if (!isTauriEnv()) {
      pushToast('JSON updated. You can see it in Technical view.', 'success');
      return;
    }
    try {
      const info = await detectAsf(settingsRef.current.account.asfFolder);
      const restart = connectedRef.current || info.processRunning;
      // ArchiSteamFarm would restart on its own as soon as a file changes, so do it in order instead
      const saved = await saveConfigFiles(settingsRef.current, info, async () => {
        if (restart) await stopEngine();
      });
      setSettings(saved.settings);
      setAsfInfo(await detectAsf(settingsRef.current.account.asfFolder));
      if (saved.changed.length === 0) {
        pushToast('Everything is already saved.', 'info');
        return;
      }
      const msg = `Saved ${saved.changed.join(' and ')}.`;
      logEvent('success', msg);
      pushToast(restart ? `${msg} Reconnecting with the new settings…` : msg, 'success');
      if (restart) await handleStartAsf();
    } catch (err) {
      const msg = errText(err, 'Could not save the settings files.');
      pushToast(msg, 'error');
      logEvent('error', msg);
    }
  };

  const handleSendCommand = async (command: string): Promise<string> => {
    if (previewMode) {
      return `[Sample Preview] Simulated response for "${command}": OK`;
    }
    if (!isTauriEnv() || !connected) {
      return 'ArchiSteamFarm is not running yet. Connect from the Account page.';
    }
    try {
      return (await api<string>('POST', '/Api/Command', { Command: command }, 60)) || 'Done.';
    } catch (err) {
      return errText(err, 'Command failed.');
    }
  };

  const recentLogs = useMemo(() => linesSince(logs, logsSince), [logs, logsSince]);
  const signIn = deriveSignIn({
    connected: connected || previewMode,
    engineRunning,
    engineError: previewMode ? '' : engineError,
    bot,
    waitingForPhone,
    logs: recentLogs,
  });
  const needsAuth = ['qr', 'phone', 'input'].includes(signIn.phase);
  const activeCount = settings.games.filter((g) => g.enabled && !g.limitReached).length;
  const gate = evaluateRunGate(settings, hours);
  const accountName =
    (previewMode ? bot?.Nickname : bot?.Nickname || settings.linkedAccount?.nickname) ||
    settings.account.steamLogin ||
    bot?.s_SteamID ||
    'your account';

  // Pressing Start is finished once games really run, or once something else has to happen first
  const startBlocked =
    needsAuth ||
    !gate.allowed ||
    (signIn.phase === 'failed' && !engineBusyRef.current) ||
    (signIn.phase === 'connected' && bot?.IsPlayingPossible === false);
  const gamesRunning = runningIds.length > 0;
  useEffect(() => {
    if (!starting) return;
    if (gamesRunning) {
      setStarting(false);
      logEvent('success', 'Started your games.');
      pushToast('Your games are running.', 'success');
      return;
    }
    if (startBlocked) {
      setStarting(false);
      return;
    }
    const giveUp = setTimeout(() => {
      setStarting(false);
      pushToast('Nothing is running yet. Technical view shows what ArchiSteamFarm is doing.', 'warn');
    }, 4 * MINUTE);
    return () => clearTimeout(giveUp);
  }, [starting, gamesRunning, startBlocked, setStarting, logEvent, pushToast]);

  // While games run together the farmer itself is paused, so show the queue found beforehand
  const shownBot: AsfBotSnapshot | null =
    bot?.CardsFarmer && !previewMode && cardQueue.length > 0 && bot.CardsFarmer.GamesToFarm.length === 0
      ? {
          ...bot,
          CardsFarmer: {
            ...bot.CardsFarmer,
            GamesToFarm: cardQueue,
            CurrentGamesFarming: cardQueue.filter((c) => runningIds.includes(c.AppID)),
          },
        }
      : bot;

  const chipTone =
    signIn.phase === 'connected' ? 'ok' : signIn.phase === 'failed' ? 'danger' : signIn.phase === 'stopped' ? '' : 'warn';
  const chipText = previewMode
    ? 'Sample preview'
    : signIn.phase === 'connected'
      ? `Connected as ${accountName}`
      : needsAuth
        ? 'Steam needs you'
        : signIn.phase === 'failed'
          ? 'Not connected'
          : signIn.phase === 'starting'
            ? 'Starting…'
            : signIn.phase === 'connecting'
              ? 'Signing in…'
              : 'Not connected';
  const chipAvatar = signIn.phase === 'connected' ? avatarUrl(bot?.AvatarHash) : '';
  const wizardOpen = hydrated && (showWizard || (!settings.onboardingCompleted && !wizardDismissed));

  const focusedArtGame =
    settings.games.find((g) => g.appId === selectedAppId) ||
    settings.games[0] ||
    null;

  return (
    <div className="app-shell">
      <div className="ambient-layer" aria-hidden="true">
        {focusedArtGame?.headerImage && (
          <img
            src={focusedArtGame.heroImage || focusedArtGame.headerImage}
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
          <button
            type="button"
            className="status-chip"
            title={signIn.phase === 'connected' ? `${chipText}. Open Account` : 'Open Account'}
            onClick={() => {
              setSettings((p) => ({ ...p, viewMode: 'simple' }));
              setPage('account');
            }}
          >
            {chipAvatar && <img
                src={chipAvatar}
                alt=""
                className="status-avatar"
                onError={(e) => (e.currentTarget.style.display = 'none')}
              />}
            <span className={`status-dot ${chipTone}`} />
            <span className="status-chip-text">{chipText}</span>
          </button>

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
            bot={shownBot}
            signIn={signIn}
            accountName={accountName}
            gate={gate}
            runningIds={runningIds}
            pausedByUser={pausedByUser}
            starting={!pausedByUser && (starting || (scanningCards && runningIds.length === 0))}
            scanningCards={scanningCards}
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
            lookingUpNames={lookingUpNames && unnamedCount > 0}
            onAddGame={handleAddGame}
            onRemoveGame={handleRemoveGame}
            onToggleGame={handleToggleGame}
            onEditHourPlan={handleEditHourPlan}
            onResetGameHours={handleResetGameHours}
            onResetSessionAll={handleResetSessionAll}
            onExportCsv={handleExportCsv}
          />
        ) : page === 'rules' ? (
          <RulesSchedulePage
            settings={settings}
            onChange={setSettings}
            onSaveAndApply={handleSaveJson}
          />
        ) : page === 'account' ? (
          <AccountSetupPage
            settings={settings}
            asfInfo={asfInfo}
            configProblems={configProblems}
            lookingUpNames={lookingUpNames && unnamedCount > 0}
            bot={bot}
            signIn={signIn}
            accountName={accountName}
            connected={connected}
            engineRunning={engineRunning}
            onChange={setSettings}
            onRefreshFolder={refreshAsfFolder}
            onSelectBot={handleSelectBot}
            onDownloadAsf={handleDownloadAsf}
            onGenerateAndSaveJson={handleSaveJson}
            onConnect={handleStartAsf}
            onDisconnect={handleStopEngine}
            onSendAuthInput={sendAuthInput}
            onUseCodeInstead={handleUseCodeInstead}
            onNotify={pushToast}
            onSwitchToTechnical={() => setSettings((p) => ({ ...p, viewMode: 'technical' }))}
            onOpenWizard={() => setShowWizard(true)}
          />
        ) : (
          <AboutPage />
        )}
      </main>

      {wizardOpen && (
        <OnboardingWizard
          settings={settings}
          asfInfo={asfInfo}
          configProblems={configProblems}
          lookingUpNames={lookingUpNames && unnamedCount > 0}
          signIn={signIn}
          bot={bot}
          accountName={accountName}
          onChange={setSettings}
          onRefreshFolder={refreshAsfFolder}
          onSelectBot={handleSelectBot}
          onDownloadAsf={handleDownloadAsf}
          onConnect={handleStartAsf}
          onCancelConnect={handleStopEngine}
          onSendAuthInput={sendAuthInput}
          onUseCodeInstead={handleUseCodeInstead}
          onNotify={pushToast}
          onClose={(finished, goToPage) => {
            if (finished) setSettings((prev) => ({ ...prev, onboardingCompleted: true, viewMode: 'simple' }));
            setWizardDismissed(true);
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
