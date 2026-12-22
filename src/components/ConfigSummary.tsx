import { AlertTriangle, CheckCircle2, HelpCircle, Loader2 } from 'lucide-react';
import { AppSettings, AsfFolderInfo } from '../types';
import { hasPlaceholderName } from '../lib/defaults';
import { GameArtwork } from './GameArtwork';

interface ConfigSummaryProps {
  settings: AppSettings;
  asfInfo: AsfFolderInfo;
  problems: string[];
  lookingUpNames: boolean;
  onSelectBot: (name: string) => void;
}

/** Shows in plain words what was read from the existing ArchiSteamFarm files, so it can be checked. */
export function ConfigSummary({ settings, asfInfo, problems, lookingUpNames, onSelectBot }: ConfigSummaryProps) {
  const { account, configSync } = settings;
  const listed = new Set(configSync.gameIds);
  const games = settings.games.filter((g) => listed.has(g.appId));

  return (
    <div className="config-summary">
      {problems.map((p) => (
        <p key={p} className="signin-problem">
          <AlertTriangle size={15} />
          {p}
        </p>
      ))}

      <dl className="config-facts">
        <div>
          <dt>Settings file</dt>
          <dd>
            {asfInfo.botConfigs.length > 1 ? (
              <select
                className="select"
                aria-label="Account file to use"
                value={account.botName}
                onChange={(e) => onSelectBot(e.target.value)}
              >
                {asfInfo.botConfigs.map((n) => (
                  <option key={n} value={n}>
                    {n}.json
                  </option>
                ))}
              </select>
            ) : (
              `${account.botName}.json`
            )}
          </dd>
        </div>
        <div>
          <dt>Steam login name</dt>
          <dd>{account.steamLogin || 'Not in the file'}</dd>
        </div>
        <div>
          <dt>Password</dt>
          <dd>{account.steamPassword ? 'Saved in the file' : 'Not in the file'}</dd>
        </div>
        <div className="wide">
          <dt>Folder</dt>
          <dd title={asfInfo.configDir}>{asfInfo.configDir}</dd>
        </div>
      </dl>

      <div>
        <div className="config-games-title">
          {games.length === 0
            ? 'No games are listed in this file'
            : `${games.length} ${games.length === 1 ? 'game' : 'games'} in this file`}
          {lookingUpNames && <Loader2 size={13} className="spin" />}
        </div>
        {games.length === 0 ? (
          <p className="signin-text">You can add games by name after connecting.</p>
        ) : (
          <ul className="config-games">
            {games.map((g) => {
              const unnamed = hasPlaceholderName(g);
              return (
                <li key={g.appId}>
                  <div className="search-thumb">
                    <GameArtwork appId={g.appId} name={g.name} src={g.headerImage} compact />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="search-name" title={g.name}>
                      {unnamed ? (lookingUpNames ? 'Looking up name…' : 'Name not found on Steam') : g.name}
                    </div>
                    <div className="search-id">#{g.appId}</div>
                  </div>
                  <OwnershipTag owned={g.owned} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function OwnershipTag({ owned }: { owned?: boolean }) {
  if (owned === true) {
    return (
      <span className="owned-tag ok">
        <CheckCircle2 size={13} /> In your library
      </span>
    );
  }
  if (owned === false) {
    return (
      <span className="owned-tag warn">
        <AlertTriangle size={13} /> Not in your library
      </span>
    );
  }
  return (
    <span className="owned-tag" title="Checked as soon as you are connected">
      <HelpCircle size={13} /> Library not checked yet
    </span>
  );
}
