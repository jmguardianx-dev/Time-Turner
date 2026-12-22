import { useEffect, useState, FormEvent } from 'react';
import {
  Search,
  Plus,
  Download,
  RotateCcw,
  Trash2,
  Pause,
  Play,
  Loader2,
} from 'lucide-react';
import { AppSettings, HoursStore, SteamSearchItem } from '../types';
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
import { OwnershipTag } from './ConfigSummary';
import { GameArtwork } from './GameArtwork';

interface GamesHoursPageProps {
  settings: AppSettings;
  hours: HoursStore;
  lookingUpNames: boolean;
  onAddGame: (appId: number, name: string, headerImage: string) => void;
  onRemoveGame: (appId: number) => void;
  onToggleGame: (appId: number) => void;
  onSetGameLimit: (appId: number, limitHours: number | null) => void;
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
  onSetGameLimit,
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
            <h2 className="panel-title">Hour limits & logged time</h2>
            <p className="panel-desc">
              Every game tracks this session, today, and all-time hours. Set an optional hour limit and Time Turner stops that game automatically when it reaches the target.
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
                  <th>Session</th>
                  <th>Today</th>
                  <th>All-time</th>
                  <th>Hour limit</th>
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
                      <td className="tabular">{formatClock(sessionSec)}</td>
                      <td className="tabular">{formatHoursShort(todaySec)}</td>
                      <td className="tabular" style={{ fontWeight: 500 }}>
                        {formatHoursShort(totalSec)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <HourLimitInput
                            label={`Hour limit in hours for ${game.name}`}
                            value={game.hourLimit}
                            onCommit={(limit) => onSetGameLimit(game.appId, limit)}
                          />
                          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>h</span>
                        </div>
                      </td>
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

/** Applies the limit when typing is finished, so half-typed values like "0." or "1" (of "12") do nothing. */
function HourLimitInput({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number | null;
  onCommit: (limit: number | null) => void;
}) {
  const [text, setText] = useState(value == null ? '' : String(value));
  useEffect(() => setText(value == null ? '' : String(value)), [value]);

  const commit = () => {
    const num = Number(text);
    const next = text.trim() === '' ? null : Number.isFinite(num) && num > 0 ? num : value;
    if (next !== value) onCommit(next);
    setText(next == null ? '' : String(next));
  };

  return (
    <input
      type="number"
      min={0}
      step="any"
      className="input tabular"
      aria-label={label}
      style={{ width: 82, minHeight: 30, padding: '4px 8px' }}
      placeholder="None"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}
