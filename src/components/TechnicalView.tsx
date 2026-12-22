import { useState, FormEvent } from 'react';
import { Copy, Check, Download, Send, RefreshCw, Search } from 'lucide-react';
import { AppSettings } from '../types';
import { buildBotConfigObject, buildGlobalConfigObject } from '../lib/defaults';
import { saveTextWithDialog } from '../lib/bridge';

interface TechnicalViewProps {
  settings: AppSettings;
  logs: string[];
  connected: boolean;
  onRefreshLogs: () => void;
  onSendCommand: (command: string) => Promise<string>;
}

type TechTab = 'global' | 'bot' | 'log' | 'console';

export function TechnicalView({
  settings,
  logs,
  connected,
  onRefreshLogs,
  onSendCommand,
}: TechnicalViewProps) {
  const [tab, setTab] = useState<TechTab>('bot');
  const [copied, setCopied] = useState(false);
  const [logFilter, setLogFilter] = useState('');
  const [commandInput, setCommandInput] = useState('');
  const [history, setHistory] = useState<Array<{ cmd: string; out: string; at: string }>>([]);
  const [runningCmd, setRunningCmd] = useState(false);

  const botFileName = `${settings.account.botName || 'MainAccount'}.json`;
  const globalJsonText = JSON.stringify(buildGlobalConfigObject(settings), null, 2);
  const botJsonText = JSON.stringify(buildBotConfigObject(settings), null, 2);

  const activeJsonText = tab === 'global' ? globalJsonText : botJsonText;
  const activeFileName = tab === 'global' ? 'ASF.json' : botFileName;

  const filteredLogs = logFilter.trim()
    ? logs.filter((l) => l.toLowerCase().includes(logFilter.toLowerCase()))
    : logs;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeJsonText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleExport = async () => {
    await saveTextWithDialog(activeFileName, activeJsonText, 'JSON settings file', 'json');
  };

  const handleRunCommand = async (e: FormEvent) => {
    e.preventDefault();
    const cmd = commandInput.trim();
    if (!cmd) return;
    setRunningCmd(true);
    try {
      const out = await onSendCommand(cmd);
      setHistory((prev) => [
        { cmd, out, at: new Date().toLocaleTimeString() },
        ...prev.slice(0, 29),
      ]);
      setCommandInput('');
    } finally {
      setRunningCmd(false);
    }
  };

  return (
    <div className="page-wrap">
      <div className="panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
        <div>
          <h2 className="panel-title">Technical view</h2>
          <p className="panel-desc">
            Inspect the exact JSON files Time Turner builds, read the raw ArchiSteamFarm log, or run commands directly.
          </p>
        </div>
        <div className="segmented" role="tablist" aria-label="Technical view sections">
          <button type="button" className={tab === 'bot' ? 'active brass' : ''} onClick={() => setTab('bot')}>
            {botFileName}
          </button>
          <button type="button" className={tab === 'global' ? 'active brass' : ''} onClick={() => setTab('global')}>
            ASF.json
          </button>
          <button type="button" className={tab === 'log' ? 'active brass' : ''} onClick={() => setTab('log')}>
            Raw log ({logs.length})
          </button>
          <button type="button" className={tab === 'console' ? 'active brass' : ''} onClick={() => setTab('console')}>
            Commands
          </button>
        </div>
      </div>

      {(tab === 'bot' || tab === 'global') && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Generated {activeFileName}</h2>
              <p className="panel-desc">
                Built automatically from your Simple view settings, schedules, games, and rules.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={handleCopy}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy JSON'}
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleExport}>
                <Download size={14} />
                Export file
              </button>
            </div>
          </div>
          <pre className="code-box">{activeJsonText}</pre>
        </section>
      )}

      {tab === 'log' && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Raw ArchiSteamFarm activity log</h2>
              <p className="panel-desc">
                Live lines straight from the background engine.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <div className="input-with-icon">
                <Search size={14} />
                <input
                  type="text"
                  className="input"
                  style={{ width: 200, minHeight: 32 }}
                  placeholder="Filter lines…"
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value)}
                />
              </div>
              <button type="button" className="btn btn-sm" onClick={onRefreshLogs}>
                <RefreshCw size={13} />
                Refresh
              </button>
            </div>
          </div>
          <div className="code-box" style={{ whiteSpace: 'normal', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {filteredLogs.length === 0 ? (
              <div style={{ color: 'var(--text-tertiary)' }}>
                No log lines yet. Start ArchiSteamFarm or switch to preview mode to see sample output.
              </div>
            ) : (
              filteredLogs.map((line, i) => {
                const lower = line.toLowerCase();
                const cls = lower.includes('|error|') || lower.includes('exception')
                  ? 'error'
                  : lower.includes('|warn|')
                    ? 'warn'
                    : '';
                return (
                  <div key={`${i}-${line.slice(0, 12)}`} className={`log-line ${cls}`}>
                    {line}
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {tab === 'console' && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Manual command bar</h2>
              <p className="panel-desc">
                Send standard ArchiSteamFarm commands (for example: <code>status</code>, <code>pause</code>, <code>resume</code>, or <code>play {settings.account.botName || 'MainAccount'} 413150,367520</code>).
              </p>
            </div>
          </div>
          <form onSubmit={handleRunCommand} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input
              type="text"
              className="input"
              style={{ fontFamily: 'var(--font-mono)' }}
              placeholder={connected ? 'Enter an ASF command…' : 'Start ArchiSteamFarm to send commands (or try "status")'}
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={runningCmd || !commandInput.trim()}>
              <Send size={14} />
              Run
            </button>
          </form>

          <div className="code-box" style={{ minHeight: 180 }}>
            {history.length === 0
              ? 'Command responses will appear here.'
              : history
                  .map((h) => `[${h.at}] > ${h.cmd}\n${h.out}`)
                  .join('\n\n')}
          </div>
        </section>
      )}
    </div>
  );
}
