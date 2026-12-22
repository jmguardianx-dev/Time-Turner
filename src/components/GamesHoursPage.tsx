import { useState, FormEvent } from 'react';
import {
  Search,
  Minus,
  Plus,
  Download,
  RotateCcw,
  Trash2,
  Pause,
  Play,
  Loader2,
} from 'lucide-react';
import { AppSettings, HoursStore, ManagedGame, SteamSearchItem } from '../types';
import {
  MAX_SIMULTANEOUS_GAMES,
  formatClock,
  formatHoursShort,
  hasPlaceholderName,
  placeholderGameName,
  steamHeaderUrl,
  todayKey,
} from '../lib/defaults';
import { errText, searchSteamGames } from '../lib/bridge';
import { HourPlanField, editHourPlan, formatPlanHours, getHourPlan } from '../lib/hourPlan';
import { OwnershipTag } from './ConfigSummary';
import { GameArtwork } from './GameArtwork';

interface GamesHoursPageProps {
  settings: AppSettings;
  hours: HoursStore;
  lookingUpNames: boolean;
  onAddGame: (appId: number, name: string, headerImage: string) => void;
  onRemoveGame: (appId: number) => void;
  onToggleGame: (appId: number) => void;
  onEditHourPlan: (appId: number, field: HourPlanField, value: number | null) => void;
  onResetGameHours: (appId: number) => void;
  onResetSessionAll: () => void;
  onExportCsv: () => void;
}

export function GamesHoursPage({
  settings,
  hours,
  lookingUpNames,
  onAddGame,
  onRemoveGame,
  onToggleGame,
  onEditHourPlan,
  onResetGameHours,
  onResetSessionAll,
  onExportCsv,
}: GamesHoursPageProps) {
  const [query, setQuery] = useState('');
  const [manualId, setManualId] = useState('');
  const [results, setResults] = useState<SteamSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const today = todayKey();

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearching(true);
    setSearchError('');
    try {
      const items = await searchSteamGames(trimmed);
      setResults(items);
      if (items.length === 0) {
        setSearchError('No matching Steam games found. Try another name or add by Steam ID below.');
      }
    } catch (err) {
      setSearchError(
        errText(err, 'Could not search Steam right now. You can still add a game by its number below.')
      );
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleAddManual = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number(manualId.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) return;
    onAddGame(parsed, placeholderGameName(parsed), steamHeaderUrl(parsed));
    setManualId('');
  };

  const enabledCount = settings.games.filter((g) => g.enabled && !g.limitReached).length;

  return (
    <div className="page-wrap">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Search Steam games</h2>
            <p className="panel-desc">
              Find games by name to add them with their official cover art. You can run up to {MAX_SIMULTANEOUS_GAMES} games at once ({enabledCount} active right now).
            </p>
          </div>
        </div>

        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div className="input-with-icon" style={{ flex: '1 1 260px' }}>
            <Search size={15} />
            <input
              type="text"
              className="input"
              placeholder="Search by game title (for example, Stardew Valley or Hades)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={searching || !query.trim()}>
            {searching ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
            {searching ? 'Searching…' : 'Search Steam'}
          </button>
        </form>

        {searchError && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--warn)' }}>
            {searchError}
          </div>
        )}

        {results.length > 0 && (
          <div className="search-results">
            {results.map((item) => {
              const alreadyAdded = settings.games.some((g) => g.appId === item.appId);
              return (
                <div key={item.appId} className="search-result-row">
                  <div className="search-thumb">
                    <GameArtwork
                      appId={item.appId}
                      name={item.name}
                      src={item.headerImage}
                      compact
                    />
                  </div>
                  <div className="search-meta">
                    <div className="search-name" title={item.name}>
                      {item.name}
                    </div>
                    <div className="search-id">#{item.appId}</div>
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm ${alreadyAdded ? '' : 'btn-primary'}`}
                    disabled={alreadyAdded || settings.games.length >= MAX_SIMULTANEOUS_GAMES}
                    onClick={() => onAddGame(item.appId, item.name, item.headerImage)}
                  >
                    {alreadyAdded ? 'Added' : 'Add'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

          <form
            onSubmit={handleAddManual}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginTop: 14,
              paddingTop: 14,
              borderTop: '1px solid var(--border)',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Already know the Steam game number?
            </span>
            <input
              type="text"
              inputMode="numeric"
              className="input"
              style={{ width: 150, minHeight: 31 }}
              placeholder="e.g. 413150"
              value={manualId}
              onChange={(e) => setManualId(e.target.value.replace(/\D/g, ''))}
            />
            <button type="submit" className="btn btn-sm" disabled={!manualId.trim()}>
              <Plus size={14} />
              Add by number
            </button>
          </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Hours & targets</h2>
            <p className="panel-desc">
              Enter the hours Steam shows for a game now, then the target you want. Time Turner works out how long to run it and stops it there. You can also just set the hours to run.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button type="button" className="btn btn-sm" onClick={onResetSessionAll}>
              <RotateCcw size={13} />
              Reset session
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onExportCsv}>
              <Download size={13} />
              Save to Spreadsheet
            </button>
          </div>
        </div>

        {settings.games.length === 0 ? (
          <div className="empty-state">
            <h3>Nothing logged yet</h3>
            <p>
              Use the search bar above to add one or more Steam games. Cover art, timers, and hour targets will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Game</th>
                  <th>Logged here</th>
                  <th>Current hours</th>
                  <th>Target hours</th>
                  <th>Hours to run</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {settings.games.map((game) => {
                  const stat = hours.games[String(game.appId)];
                  const sessionSec = stat?.sessionSeconds || 0;
                  const todaySec = stat?.dailySeconds?.[today] || 0;
                  const totalSec = stat?.totalSeconds || 0;

                  return (
                    <tr key={game.appId}>
                      <td>
                        <div className="table-game-cell">
                          <div className="table-art">
                            <GameArtwork
                              appId={game.appId}
                              name={game.name}
                              src={game.headerImage}
                              compact
                            />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 500,
                                maxWidth: 220,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                              title={game.name}
                            >
                              {hasPlaceholderName(game) && lookingUpNames ? 'Looking up name…' : game.name}
                            </div>
                            <div className="search-id">#{game.appId}</div>
                            {game.owned !== undefined && <OwnershipTag owned={game.owned} />}
                          </div>
                        </div>
                      </td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 500 }} title="This session">
                          {formatClock(sessionSec)}
                        </div>
                        <div className="search-id">Today {formatHoursShort(todaySec)}</div>
                        <div className="search-id">All-time {formatHoursShort(totalSec)}</div>
                      </td>
                      <HourPlanCells
                        game={game}
                        loggedSeconds={totalSec}
                        onEdit={(field, value) => onEditHourPlan(game.appId, field, value)}
                      />
                      <td>
                        {game.limitReached ? (
                          <span className="status-pill warn">Limit reached</span>
                        ) : game.enabled ? (
                          <span className="status-pill ok">Active</span>
                        ) : (
                          <span className="status-pill neutral">Paused</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm btn-icon"
                            title={game.enabled ? 'Pause game' : 'Start game'}
                            onClick={() => onToggleGame(game.appId)}
                          >
                            {game.enabled ? <Pause size={14} /> : <Play size={14} />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm btn-icon"
                            title="Reset this game's logged hours"
                            onClick={() => onResetGameHours(game.appId)}
                          >
                            <RotateCcw size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm btn-icon"
                            title={`Remove ${game.name}`}
                            onClick={() => onRemoveGame(game.appId)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * Current hours, target and hours to run. Typing in one updates the others right away,
 * but nothing is applied until typing is finished, so a half-typed "1" of "12" does nothing.
 */
function HourPlanCells({
  game,
  loggedSeconds,
  onEdit,
}: {
  game: ManagedGame;
  loggedSeconds: number;
  onEdit: (field: HourPlanField, value: number | null) => void;
}) {
  const [draft, setDraft] = useState<{ field: HourPlanField; text: string } | null>(null);

  // undefined = not a usable number
  const parse = (text: string): number | null | undefined => {
    if (text.trim() === '') return null;
    const num = Number(text);
    return Number.isFinite(num) && num >= 0 ? num : undefined;
  };
  const parsed = draft ? parse(draft.text) : undefined;
  // Zero hours to run means no limit
  const typed = draft?.field === 'remaining' && parsed === 0 ? null : parsed;
  const plan = getHourPlan(
    draft && typed !== undefined ? editHourPlan(game, loggedSeconds, draft.field, typed) : game,
    loggedSeconds
  );

  const commit = () => {
    if (draft && typed !== undefined) onEdit(draft.field, typed);
    setDraft(null);
  };

  const input = (field: HourPlanField, label: string, placeholder: string, disabled = false) => {
    const value = plan[field];
    return (
      <input
        type="number"
        min={0}
        step={0.5}
        className="input tabular hour-input"
        aria-label={`${label} for ${game.name}`}
        placeholder={placeholder}
        disabled={disabled}
        title={disabled ? 'Enter your current hours first' : undefined}
        value={draft?.field === field ? draft.text : value == null ? '' : formatPlanHours(Math.max(0, value))}
        onChange={(e) => setDraft({ field, text: e.target.value })}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') setDraft(null);
        }}
      />
    );
  };

  // Next half hour up or down: 7.3 becomes 7.5 or 7
  const remaining = Math.max(0, plan.remaining ?? 0);
  const up = Math.floor(remaining * 2 + 1.001) / 2;
  const down = Math.ceil(remaining * 2 - 1.001) / 2;

  return (
    <>
      <td>{input('current', 'Current hours', 'Enter')}</td>
      <td>{input('target', 'Target hours', 'None', plan.current == null)}</td>
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            aria-label={`Half an hour less for ${game.name}`}
            disabled={down <= 0}
            onClick={() => onEdit('remaining', down)}
          >
            <Minus size={13} />
          </button>
          {input('remaining', 'Hours to run', 'No limit')}
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            aria-label={`Half an hour more for ${game.name}`}
            onClick={() => onEdit('remaining', up)}
          >
            <Plus size={13} />
          </button>
        </div>
        {plan.current != null && plan.target != null && plan.remaining != null && (
          <div className={`hour-sum tabular ${plan.remaining <= 0 ? 'warn' : ''}`}>
            {plan.remaining > 0
              ? `${formatPlanHours(plan.target)} − ${formatPlanHours(plan.current)} = ${formatPlanHours(plan.remaining)}h`
              : 'Target already reached'}
          </div>
        )}
      </td>
    </>
  );
}
