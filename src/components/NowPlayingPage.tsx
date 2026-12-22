import { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Plus,
  RotateCcw,
  Terminal,
  Trash2,
  AlertTriangle,
  Layers,
  Loader2,
} from 'lucide-react';
import {
  AppSettings,
  AsfBotSnapshot,
  HoursStore,
  ManagedGame,
  PageId,
} from '../types';
import {
  formatClock,
  formatHoursShort,
  todayKey,
} from '../lib/defaults';
import { RunGate } from '../lib/playback';
import { SignInState } from '../lib/signin';
import { GameArtwork } from './GameArtwork';

interface NowPlayingPageProps {
  settings: AppSettings;
  hours: HoursStore;
  bot: AsfBotSnapshot | null;
  signIn: SignInState;
  accountName: string;
  gate: RunGate;
  /** Games ArchiSteamFarm was told to run right now */
  runningIds: number[];
  pausedByUser: boolean;
  /** Start was pressed or happens by itself, and no game runs yet */
  starting: boolean;
  scanningCards: boolean;
  previewMode: boolean;
  selectedAppId: number | null;
  onSelectGame: (appId: number) => void;
  onStartOrResume: () => void;
  onPauseAll: () => void;
  onStopEngine: () => void;
  onToggleGame: (appId: number) => void;
  onRemoveGame: (appId: number) => void;
  onResetGameLimit: (appId: number) => void;
  onNavigate: (page: PageId) => void;
  onSwitchToTechnical: () => void;
  onTogglePreview: () => void;
}

const TRACK_COLORS = ['var(--track-1)', 'var(--track-2)', 'var(--track-3)', 'var(--track-4)'];

export function NowPlayingPage({
  settings,
  hours,
  bot,
  signIn,
  accountName,
  gate,
  runningIds,
  pausedByUser,
  starting,
  scanningCards,
  previewMode,
  selectedAppId,
  onSelectGame,
  onStartOrResume,
  onPauseAll,
  onStopEngine,
  onToggleGame,
  onRemoveGame,
  onResetGameLimit,
  onNavigate,
  onSwitchToTechnical,
  onTogglePreview,
}: NowPlayingPageProps) {
  const today = todayKey();
  const online = signIn.phase === 'connected';
  const needsAuth = ['qr', 'phone', 'input'].includes(signIn.phase);
  const engineOff = signIn.phase === 'stopped' || signIn.phase === 'failed';

  const activeGames = settings.games.filter((g) => g.enabled && !g.limitReached);
  const cardFarmingCurrent = bot?.CardsFarmer?.CurrentGamesFarming || [];
  const cardQueue = bot?.CardsFarmer?.GamesToFarm || [];

  const todayTotalSeconds = Object.values(hours.games).reduce(
    (sum, g) => sum + (g.dailySeconds?.[today] || 0),
    0
  );

  const focusedGame: ManagedGame | null =
    settings.games.find((g) => g.appId === selectedAppId) ||
    settings.games[0] ||
    null;

  const [heroArtUrl, setHeroArtUrl] = useState<string>('');
  useEffect(() => {
    setHeroArtUrl(focusedGame?.headerImage || '');
  }, [focusedGame?.appId, focusedGame?.headerImage]);

  const now = new Date();
  const nowPct = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100;

  let statusTone: 'ok' | 'warn' | 'neutral' = 'neutral';
  let heroEyebrow = 'Not connected';
  let heroHeadline = 'Ready when you are';
  let heroSub =
    'Connect to Steam to start your games, or preview sample data to look around first.';

  if (previewMode) {
    statusTone = 'ok';
    const cardsLabel =
      settings.mode !== 'chosen' && cardFarmingCurrent.length > 0
        ? ` + ${cardFarmingCurrent.length} card game`
        : '';
    heroEyebrow = `Sample preview · ${activeGames.length} playtime${cardsLabel} together`;
    heroHeadline = `${formatHoursShort(todayTotalSeconds)} logged today`;
    heroSub = 'The hours here are made up, so you can look around safely.';
  } else if (needsAuth) {
    statusTone = 'warn';
    heroEyebrow = 'Steam needs you';
    heroHeadline =
      signIn.phase === 'qr'
        ? 'Scan the QR code to sign in'
        : signIn.phase === 'phone'
          ? 'Approve on your phone'
          : 'Answer Steam to sign in';
    heroSub = 'Open Account to finish. Your games start right after.';
  } else if (online) {
    if (!gate.allowed) {
      statusTone = 'warn';
      heroEyebrow = `Connected as ${accountName}`;
      heroHeadline = 'Paused by your rules';
      heroSub = gate.reason;
    } else if (pausedByUser) {
      statusTone = 'warn';
      heroEyebrow = `Connected as ${accountName} · Paused`;
      heroHeadline = `${formatHoursShort(todayTotalSeconds)} logged today`;
      heroSub = 'Press Resume all to continue your games and card collecting.';
    } else if (bot?.IsPlayingPossible === false) {
      statusTone = 'warn';
      heroEyebrow = `Connected as ${accountName}`;
      heroHeadline = 'Waiting while you play';
      heroSub = 'This Steam account is playing on another device. Time Turner continues when you stop.';
    } else if (starting) {
      statusTone = 'warn';
      heroEyebrow = `Connected as ${accountName}`;
      heroHeadline = 'Starting your games…';
      heroSub = scanningCards
        ? 'Checking your account for games with trading cards left. This can take a minute or two.'
        : 'Sending your games to Steam.';
    } else if (runningIds.length > 0) {
      statusTone = 'ok';
      heroEyebrow = `Connected as ${accountName}`;
      heroHeadline = `${runningIds.length} ${runningIds.length === 1 ? 'game' : 'games'} running`;
      heroSub = `${formatHoursShort(todayTotalSeconds)} logged today.`;
    } else {
      heroEyebrow = `Connected as ${accountName}`;
      heroHeadline = 'No games running';
      heroSub =
        settings.mode === 'chosen'
          ? 'Add a game or switch one on to start.'
          : 'Checking your account for games with trading cards left. This can take a minute or two.';
    }
  } else if (signIn.phase === 'failed') {
    statusTone = 'warn';
    heroHeadline = 'Could not connect';
    heroSub = signIn.message;
  } else if (signIn.phase === 'connecting') {
    statusTone = 'warn';
    heroEyebrow = 'Signing in';
    heroHeadline = 'Waiting for Steam…';
    heroSub = signIn.message || 'This usually takes a few seconds.';
  } else if (signIn.phase === 'starting') {
    statusTone = 'warn';
    heroEyebrow = 'Starting';
    heroHeadline = 'Starting ArchiSteamFarm…';
    heroSub = 'The first start can take up to a minute.';
  }

  // Focused game metrics & SVG progress ring
  const focusedStat = focusedGame ? hours.games[String(focusedGame.appId)] : undefined;
  const focusedSession = focusedStat?.sessionSeconds || 0;
  const focusedToday = focusedStat?.dailySeconds?.[today] || 0;
  const focusedTotal = focusedStat?.totalSeconds || 0;
  const focusedLimitSec = focusedGame?.hourLimit != null ? focusedGame.hourLimit * 3600 : null;
  const focusedPct = focusedLimitSec ? Math.min(100, (focusedTotal / focusedLimitSec) * 100) : 0;

  const ringRadius = 36;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - (focusedLimitSec ? focusedPct / 100 : 0.25));

  const isGameRunning = (game: ManagedGame) =>
    game.enabled &&
    !game.limitReached &&
    !pausedByUser &&
    (previewMode || (online && runningIds.includes(game.appId)));

  const startLabel = !online ? 'Connecting…' : scanningCards ? 'Checking for cards…' : 'Starting…';

  const combinedStatusText =
    settings.mode === 'chosen'
      ? `${activeGames.length} chosen playtime ${activeGames.length === 1 ? 'game' : 'games'}`
      : settings.mode === 'cards'
        ? `${cardFarmingCurrent.length} trading card ${cardFarmingCurrent.length === 1 ? 'game' : 'games'}`
        : settings.runCardsAndGamesTogether
          ? `${activeGames.length} playtime + ${cardQueue.length} card queue together`
          : `Cards first (${cardQueue.length} left), then ${activeGames.length} playtime`;

  return (
    <div className="page-wrap">
      {needsAuth && (
        <div className="notice warn">
          <div className="notice-text">
            <AlertTriangle size={16} style={{ color: 'var(--warn)', flexShrink: 0 }} />
            <span>Steam is waiting for you to finish signing in.</span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate('account')}
          >
            Finish signing in
          </button>
        </div>
      )}

      {/* Cinema Hero Banner */}
      <section className="cinema-hero">
        {heroArtUrl && (
          <div className="cinema-hero-art" aria-hidden="true">
            <img
              src={heroArtUrl}
              alt=""
              onError={() => setHeroArtUrl('')}
            />
          </div>
        )}
        <div className="cinema-hero-scrim" aria-hidden="true" />

        <div className="cinema-hero-content">
          <div className="hero-eyebrow">
            <span className={`status-dot ${statusTone === 'neutral' ? '' : statusTone}`} />
            {heroEyebrow}
          </div>
          <h2 className="hero-serif-metric">{heroHeadline}</h2>
          <p className="hero-sub">{heroSub}</p>
        </div>

        <div className="hero-actions">
          {engineOff && !previewMode ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onStartOrResume}
                disabled={starting}
                aria-busy={starting}
              >
                {starting ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                {starting ? startLabel : signIn.phase === 'failed' ? 'Try again' : 'Connect & start'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={onTogglePreview}
              >
                Preview sample data
              </button>
            </>
          ) : (
            <>
              {(pausedByUser || runningIds.length === 0) && !(previewMode && !pausedByUser) && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onStartOrResume}
                  disabled={starting}
                  aria-busy={starting}
                >
                  {starting ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                  {starting ? startLabel : pausedByUser ? 'Resume all' : 'Start'}
                </button>
              )}
              <button type="button" className="btn" onClick={onPauseAll}>
                <Pause size={15} />
                Pause all
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={previewMode ? onTogglePreview : onStopEngine}
              >
                <Square size={14} />
                {previewMode
                  ? 'Exit preview'
                  : online
                    ? 'Disconnect'
                    : 'Cancel'}
              </button>
            </>
          )}
        </div>
      </section>

      {/* Atmospheric Glass Asymmetric Stage (Option 3) */}
      {settings.games.length === 0 ? (
        <section className="panel empty-state">
          <h3>Your shelf is empty</h3>
          <p>
            Search Steam by name to add a game. The cover art is added for you.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate('games')}
          >
            <Plus size={14} />
            Search & add games
          </button>
        </section>
      ) : (
        <section className="library-stage" aria-label="Active game gallery and focus pane">
          <div className="poster-shelf">
            {settings.games.map((game) => {
              const stat = hours.games[String(game.appId)];
              const running = isGameRunning(game);
              const isSelected = focusedGame?.appId === game.appId;
              return (
                <button
                  key={game.appId}
                  type="button"
                  className={`poster-tile ${isSelected ? 'selected' : ''}`}
                  onClick={() => onSelectGame(game.appId)}
                >
                  <div className="poster-art-wrap">
                    <GameArtwork appId={game.appId} name={game.name} src={game.headerImage} />
                  </div>
                  <div className="poster-meta">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <span
                        className={`status-dot ${
                          game.limitReached ? 'warn' : running ? 'ok' : ''
                        }`}
                      />
                      <span className="poster-name" title={game.name}>
                        {game.name}
                      </span>
                    </div>
                    <span className="poster-sub">
                      <span>{game.limitReached ? 'Limit reached' : formatHoursShort(stat?.totalSeconds || 0)}</span>
                      <span>{game.hourLimit ? `/${game.hourLimit}h` : '∞'}</span>
                    </span>
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              className="poster-add-tile"
              onClick={() => onNavigate('games')}
            >
              <Plus size={18} />
              <span>Add game</span>
            </button>
          </div>

          {focusedGame && (
            <aside className="focus-pane">
              <div className="focus-banner">
                <GameArtwork
                  appId={focusedGame.appId}
                  name={focusedGame.name}
                  src={focusedGame.headerImage}
                />
                <div className="focus-banner-overlay" />
                <div className="focus-banner-title">
                  <h3 className="focus-game-title" title={focusedGame.name}>
                    {focusedGame.name}
                  </h3>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }} className="tabular">
                    Steam ID #{focusedGame.appId} ·{' '}
                    {focusedGame.limitReached
                      ? 'Reached hour target'
                      : isGameRunning(focusedGame)
                        ? 'Running now'
                        : focusedGame.enabled
                          ? 'Not running'
                          : 'Paused'}
                  </div>
                </div>
              </div>

              <div className="focus-body">
                <div className="focus-clock-row">
                  <div>
                    <div className="focus-clock-label">This session</div>
                    <div className="focus-clock">{formatClock(focusedSession)}</div>
                    <div className="focus-totals">
                      <span>Today: {formatHoursShort(focusedToday)}</span>
                      <span>All-time: {formatHoursShort(focusedTotal)}</span>
                    </div>
                  </div>

                  <div className="ring-wrap" title={focusedLimitSec ? `${Math.round(focusedPct)}% of ${focusedGame.hourLimit}h limit` : 'No hour limit set'}>
                    <svg viewBox="0 0 88 88">
                      <circle
                        cx="44"
                        cy="44"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--bg-elevated)"
                        strokeWidth="6"
                      />
                      <circle
                        cx="44"
                        cy="44"
                        r={ringRadius}
                        fill="none"
                        stroke={focusedGame.limitReached ? 'var(--warn)' : 'var(--accent)'}
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        style={{ transition: 'stroke-dashoffset 280ms var(--ease-out)' }}
                      />
                    </svg>
                    <div className="ring-center">
                      <span className="ring-main">
                        {focusedLimitSec ? `${Math.round(focusedPct)}%` : '∞'}
                      </span>
                      <span className="ring-sub">
                        {focusedLimitSec ? `of ${focusedGame.hourLimit}h` : 'no cap'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="combined-strip">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <Layers size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    {combinedStatusText}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ height: 24, padding: '0 8px' }}
                    onClick={() => onNavigate('rules')}
                  >
                    Edit
                  </button>
                </div>

                <div className="focus-actions">
                  {focusedGame.limitReached ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onResetGameLimit(focusedGame.appId)}
                    >
                      <RotateCcw size={13} />
                      Run again
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onToggleGame(focusedGame.appId)}
                    >
                      {focusedGame.enabled ? <Pause size={13} /> : <Play size={13} />}
                      {focusedGame.enabled ? 'Pause game' : 'Start game'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onNavigate('games')}
                  >
                    Adjust limit
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-icon"
                    style={{ marginLeft: 'auto' }}
                    title={`Remove ${focusedGame.name}`}
                    aria-label={`Remove ${focusedGame.name}`}
                    onClick={() => onRemoveGame(focusedGame.appId)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </aside>
          )}
        </section>
      )}

      {/* Multi-Track Cinema Timeline (Option 2) */}
      {(settings.games.length > 0 || cardQueue.length > 0) && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Progress & 24-hour timeline</h2>
              <p className="panel-desc">
                How far each game is towards its limit. The white line is the time now.
              </p>
            </div>
            <span className="status-pill neutral tabular">
              {settings.schedule.enabled
                ? `Window: ${settings.schedule.startTime} to ${settings.schedule.endTime}`
                : 'Schedule: Anytime'}
            </span>
          </div>

          <div className="multi-timeline">
            <div className="ruler-row">
              <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>Track</div>
              <div className="ruler-ticks">
                <span>00:00</span>
                <span>04:00</span>
                <span>08:00</span>
                <span>12:00</span>
                <span>16:00</span>
                <span>20:00</span>
                <span>24:00</span>
              </div>
            </div>

            <div className="track-area">
              {settings.games.map((g, idx) => {
                const stat = hours.games[String(g.appId)];
                const totalSec = stat?.totalSeconds || 0;
                const limitSec = g.hourLimit ? g.hourLimit * 3600 : 12 * 3600;
                const pct = Math.max(4, Math.min(100, (totalSec / limitSec) * 100));
                const color = g.limitReached ? 'var(--warn)' : TRACK_COLORS[idx % TRACK_COLORS.length];

                return (
                  <div key={g.appId} className="track-row">
                    <div className="track-label">
                      <div className="track-name" title={g.name}>
                        {g.name}
                      </div>
                      <div className="track-meta">
                        {formatHoursShort(totalSec)}
                        {g.hourLimit ? ` / ${g.hourLimit}h cap` : ' logged'}
                      </div>
                    </div>
                    <div className="track-lane">
                      <div
                        className="track-bar"
                        style={{ width: `${pct}%`, background: color }}
                      >
                        {pct >= 18 ? (g.limitReached ? 'Limit reached' : `${Math.round(pct)}%`) : ''}
                      </div>
                      <div
                        className="track-now-line"
                        style={{ left: `${nowPct}%` }}
                        aria-hidden="true"
                      >
                        {idx === 0 && <span className="track-now-dot" />}
                      </div>
                    </div>
                  </div>
                );
              })}

              {settings.mode !== 'chosen' &&
                cardQueue.slice(0, 3).map((cg, idx) => {
                  const estPct = Math.max(12, Math.min(92, (cg.HoursPlayed / 4) * 100));
                  return (
                    <div key={`card-${cg.AppID}`} className="track-row">
                      <div className="track-label">
                        <div className="track-name" title={cg.GameName}>
                          {cg.GameName}
                        </div>
                        <div className="track-meta">
                          {cg.CardsRemaining} {cg.CardsRemaining === 1 ? 'card' : 'cards'} left
                        </div>
                      </div>
                      <div className="track-lane">
                        <div
                          className="track-bar"
                          style={{
                            width: `${estPct}%`,
                            background: TRACK_COLORS[(settings.games.length + idx) % TRACK_COLORS.length],
                            opacity: 0.9,
                          }}
                        >
                          {estPct >= 20 ? 'Trading cards' : ''}
                        </div>
                        <div className="track-now-line" style={{ left: `${nowPct}%` }} aria-hidden="true" />
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </section>
      )}

      {/* Pending Card Drops Strip */}
      {settings.mode !== 'chosen' && cardQueue.length > 0 && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Trading card drops</h2>
              <p className="panel-desc">
                {settings.runCardsAndGamesTogether
                  ? 'These run so Steam drops their cards. That adds playtime to them too. To run only your own games, pick Chosen games only in Rules & schedule.'
                  : 'These run first so Steam drops their cards. That adds playtime to them too.'}
              </p>
            </div>
            {bot?.CardsFarmer?.TimeRemaining && (
              <span className="status-pill neutral tabular">
                Est. left: {bot.CardsFarmer.TimeRemaining}
              </span>
            )}
          </div>
          <div className="card-queue-grid">
            {cardQueue.slice(0, 6).map((g) => {
              const farmingNow = cardFarmingCurrent.some((c) => c.AppID === g.AppID);
              return (
                <div key={g.AppID} className="queue-tile">
                  <div className="queue-thumb">
                    <GameArtwork appId={g.AppID} name={g.GameName} compact />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="poster-name" title={g.GameName}>
                      {g.GameName}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }} className="tabular">
                      {g.CardsRemaining} left · {farmingNow ? 'Running' : 'Waiting'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Plain-English Activity */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Recent activity</h2>
            <p className="panel-desc">What Time Turner did, newest first.</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onSwitchToTechnical}
          >
            <Terminal size={14} />
            Open raw log
          </button>
        </div>

        {hours.events.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>
            Nothing yet. Games starting, stopping and reaching limits show up here.
          </div>
        ) : (
          <div className="event-list">
            {hours.events.slice(0, 6).map((ev) => (
              <div key={ev.id} className="event-row">
                <span className="event-time">
                  {new Date(ev.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span
                  className={`status-dot ${
                    ev.level === 'success'
                      ? 'ok'
                      : ev.level === 'warn'
                        ? 'warn'
                        : ev.level === 'error'
                          ? 'danger'
                          : ''
                  }`}
                  style={{ marginTop: 6 }}
                />
                <span>{ev.message}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
