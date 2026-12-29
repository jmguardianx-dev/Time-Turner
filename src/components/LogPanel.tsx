import { FormEvent, useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Search, Send, X } from 'lucide-react';
import { AppSettings } from '../types';
import { buildBotConfigObject } from '../lib/defaults';

export type LogTab = 'log' | 'account' | 'commands';

interface LogPanelProps {
  initialTab: LogTab;
  settings: AppSettings;
  logs: string[];
  connected: boolean;
  onRefreshLogs: () => void;
  onSendCommand: (command: string) => Promise<string>;
  onClose: () => void;
}

export function LogPanel({
  initialTab,
  settings,
  logs,
  connected,
  onRefreshLogs,
  onSendCommand,
  onClose,
}: LogPanelProps) {
  const [tab, setTab] = useState<LogTab>(initialTab);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState('');
  const [command, setCommand] = useState('');
  const [history, setHistory] = useState<Array<{ cmd: string; out: string; at: string }>>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const accountName = settings.account.botName || 'MainAccount';
  const account = buildBotConfigObject(settings);
  // Shown and copied without the password, so it can be shared when asking for help
  if (account.SteamPassword) account.SteamPassword = '(hidden)';
  const accountText = JSON.stringify(account, null, 2);

  const needle = filter.trim().toLowerCase();
  const lines = needle ? logs.filter((l) => l.toLowerCase().includes(needle)) : logs;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tab === 'account' ? accountText : lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const run = async (e: FormEvent) => {
    e.preventDefault();
    const cmd = command.trim();
    if (!cmd) return;
    setRunning(true);
    try {
      const out = await onSendCommand(cmd);
      setHistory((prev) => [{ cmd, out, at: new Date().toLocaleTimeString() }, ...prev.slice(0, 29)]);
      setCommand('');
    } finally {
      setRunning(false);
    }
  };

  const tabs: Array<[LogTab, string]> = [
    ['log', 'Raw log'],
    ['account', `${accountName}.json`],
    ['commands', 'Commands'],
  ];

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="overlay-box" role="dialog" aria-modal="true" aria-label="ArchiSteamFarm log">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div className="segmented" role="tablist">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? 'active brass' : ''}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
            {tab === 'log' && (
              <>
                <div className="input-with-icon">
                  <Search size={14} />
                  <input
                    type="text"
                    className="input"
                    style={{ width: 180, minHeight: 32 }}
                    placeholder="Filter lines…"
                    aria-label="Filter log lines"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                </div>
                <button type="button" className="btn btn-sm" onClick={onRefreshLogs}>
                  <RefreshCw size={13} />
                  Refresh
                </button>
              </>
            )}
            {tab !== 'commands' && (
              <button type="button" className="btn btn-sm" onClick={copy}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm btn-icon" aria-label="Close" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        {tab === 'log' && (
          <div className="code-box" style={{ whiteSpace: 'normal' }}>
            {lines.length === 0 ? (
              <div style={{ color: 'var(--text-tertiary)' }}>
                {needle ? 'No lines match.' : 'Nothing yet. Lines appear once ArchiSteamFarm has started.'}
              </div>
            ) : (
              lines.map((line, i) => {
                const lower = line.toLowerCase();
                const cls =
                  lower.includes('|error|') || lower.includes('exception')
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
        )}

        {tab === 'account' && <pre className="code-box" style={{ margin: 0 }}>{accountText}</pre>}

        {tab === 'commands' && (
          <>
            <form onSubmit={run} style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                className="input"
                style={{ fontFamily: 'var(--font-mono)' }}
                placeholder={connected ? 'For example: status' : 'Connect to Steam first, then type a command'}
                aria-label="ArchiSteamFarm command"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={running || !command.trim()}>
                <Send size={14} />
                Run
              </button>
            </form>
            <div className="code-box">
              {history.length === 0
                ? 'Answers from ArchiSteamFarm appear here.'
                : history.map((h) => `[${h.at}] > ${h.cmd}\n${h.out}`).join('\n\n')}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
