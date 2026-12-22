import { useState } from 'react';
import {
  FolderOpen,
  Download,
  Power,
  FileUp,
  FileCheck2,
  ShieldCheck,
  Code2,
  Loader2,
  Eye,
  EyeOff,
  Sparkles,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import { AppSettings, AsfBotSnapshot, AsfFolderInfo } from '../types';
import {
  applyImportedBotJson,
  applyImportedGlobalJson,
  buildBotConfigObject,
  buildGlobalConfigObject,
} from '../lib/defaults';
import {
  errText,
  isTauriEnv,
  pickAndReadJson,
  pickFolder,
} from '../lib/bridge';
import { SignInMethod, parseAsfJson } from '../lib/config';
import { SignInState } from '../lib/signin';
import { AccountBadge } from './AccountBadge';
import { ConfigSummary } from './ConfigSummary';
import { LoginNameForm } from './OnboardingWizard';
import { SignInPanel } from './SignInPanel';
import { RuleToggle } from './Toggle';

interface AccountSetupPageProps {
  settings: AppSettings;
  asfInfo: AsfFolderInfo | null;
  configProblems: string[];
  lookingUpNames: boolean;
  bot: AsfBotSnapshot | null;
  signIn: SignInState;
  accountName: string;
  connected: boolean;
  engineRunning: boolean;
  onChange: (next: AppSettings) => void;
  onRefreshFolder: (overrideFolder?: string, forceImport?: boolean) => Promise<void>;
  onSelectBot: (name: string) => void;
  onDownloadAsf: () => Promise<boolean>;
  onGenerateAndSaveJson: () => Promise<void>;
  onConnect: (method?: SignInMethod) => Promise<boolean>;
  onDisconnect: () => Promise<void>;
  onSendAuthInput: (type: number, value: string) => Promise<boolean>;
  onUseCodeInstead: () => Promise<void>;
  onNotify: (msg: string, level?: 'info' | 'success' | 'warn' | 'error') => void;
  onSwitchToTechnical: () => void;
  onOpenWizard: () => void;
}

export function AccountSetupPage({
  settings,
  asfInfo,
  configProblems,
  lookingUpNames,
  bot,
  signIn,
  accountName,
  connected,
  engineRunning,
  onChange,
  onRefreshFolder,
  onSelectBot,
  onDownloadAsf,
  onGenerateAndSaveJson,
  onConnect,
  onDisconnect,
  onSendAuthInput,
  onUseCodeInstead,
  onNotify,
  onSwitchToTechnical,
  onOpenWizard,
}: AccountSetupPageProps) {
  const [downloading, setDownloading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [jsonTab, setJsonTab] = useState<'generate' | 'upload'>('generate');
  const [generateTab, setGenerateTab] = useState<'mandatory' | 'optional'>('mandatory');
  const [lastImportedName, setLastImportedName] = useState<string>('');
  const { account } = settings;

  const withBusy = async (action: () => Promise<unknown>) => {
    setBusyAction(true);
    try {
      await action();
    } finally {
      setBusyAction(false);
    }
  };

  const handleChooseFolder = async () => {
    const folder = await pickFolder();
    if (!folder) return;
    await onRefreshFolder(folder, true);
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await onDownloadAsf();
    } finally {
      setDownloading(false);
    }
  };

  const handleImportJson = async () => {
    try {
      const picked = await pickAndReadJson();
      if (!picked) return;
      const parsed = parseAsfJson(picked.content);

      const lower = picked.name.toLowerCase();
      if (lower === 'asf.json' || 'AutoRestart' in parsed || 'IPC' in parsed || 'FarmingDelay' in parsed) {
        const next = applyImportedGlobalJson(settings, parsed);
        onChange(next);
        setLastImportedName(picked.name);
        onNotify(`Imported global settings from ${picked.name}.`, 'success');
      } else {
        const botName = picked.name.replace(/\.json$/i, '');
        const next = applyImportedBotJson(settings, parsed, botName);
        onChange(next);
        setLastImportedName(picked.name);
        onNotify(`Imported account settings from ${picked.name}.`, 'success');
      }
    } catch (err) {
      onNotify(`Could not use that file: ${errText(err, 'it is not valid JSON.')}`, 'error');
    }
  };

  const globalJsonPreview = buildGlobalConfigObject(settings);
  const botJsonPreview = buildBotConfigObject(settings);
  const desktopMode = isTauriEnv();

  const attempting = !['stopped', 'failed', 'connected'].includes(signIn.phase);

  return (
    <div className="page-wrap">
      <section className="panel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <AccountBadge settings={settings} bot={bot} signIn={signIn} accountName={accountName} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {signIn.phase === 'connected' || attempting ? (
              <button type="button" className="btn" disabled={busyAction} onClick={() => withBusy(onDisconnect)}>
                <Power size={15} />
                {signIn.phase === 'connected' ? 'Disconnect' : 'Cancel'}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busyAction || !desktopMode || !asfInfo?.installed}
                onClick={() => withBusy(() => onConnect())}
              >
                {busyAction ? <Loader2 size={15} className="spin" /> : <Power size={15} />}
                Connect
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={onOpenWizard}>
              <Sparkles size={15} />
              {settings.linkedAccount ? 'Use another account' : 'Open setup guide'}
            </button>
          </div>
        </div>

        {(attempting || signIn.phase === 'failed') && (
          <div className="account-signin">
            <SignInPanel
              signIn={signIn}
              onSendAuthInput={onSendAuthInput}
              onUseCodeInstead={onUseCodeInstead}
              onNotify={onNotify}
            />
          </div>
        )}
        {signIn.phase === 'connected' && account.rememberLogin && !account.steamLogin && (
          <LoginNameForm settings={settings} onChange={onChange} />
        )}
      </section>

      {desktopMode && asfInfo && asfInfo.botConfigs.length > 0 && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">What your settings file contains</h2>
              <p className="panel-desc">Read directly from your ArchiSteamFarm folder.</p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => onRefreshFolder(undefined, true)}>
              Read again
            </button>
          </div>
          <ConfigSummary
            settings={settings}
            asfInfo={asfInfo}
            problems={configProblems}
            lookingUpNames={lookingUpNames}
            onSelectBot={onSelectBot}
          />
        </section>
      )}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">ArchiSteamFarm engine</h2>
            <p className="panel-desc">
              Time Turner runs the official ArchiSteamFarm program silently behind the scenes with the black terminal window hidden.
            </p>
          </div>
          <span className={`status-pill ${connected ? 'ok' : asfInfo?.installed ? 'neutral' : 'warn'}`}>
            {connected
              ? 'Running'
              : engineRunning
                ? 'Starting'
                : asfInfo?.installed
                  ? 'Ready'
                  : desktopMode
                    ? 'Not installed yet'
                    : 'Windows app feature'}
          </span>
        </div>

        <div className="field" style={{ marginBottom: 14 }}>
          <label className="field-label" htmlFor="asf-folder">
            Engine folder
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              id="asf-folder"
              type="text"
              className="input"
              style={{ flex: '1 1 260px' }}
              placeholder="Default Windows app folder (leave blank for automatic)"
              value={account.asfFolder}
              onChange={(e) => onChange({ ...settings, account: { ...account, asfFolder: e.target.value } })}
              onBlur={() => onRefreshFolder()}
            />
            <button type="button" className="btn" onClick={handleChooseFolder} disabled={!desktopMode}>
              <FolderOpen size={15} />
              Browse folder
            </button>
          </div>
          {asfInfo && (
            <div className="field-hint">
              {asfInfo.installed
                ? `Found ArchiSteamFarm at ${asfInfo.exePath}`
                : 'Click "Download latest" below to automatically install the official Windows release.'}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            onClick={handleDownload}
            disabled={downloading || !desktopMode}
          >
            {downloading ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
            {downloading ? 'Downloading…' : asfInfo?.installed ? 'Update ArchiSteamFarm' : 'Download latest ArchiSteamFarm'}
          </button>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <h2 className="panel-title">Settings files</h2>
            <p className="panel-desc">
              Upload an existing settings file you already have, or generate one cleanly right here.
            </p>
          </div>
          <div className="segmented" role="tablist" aria-label="JSON setup method">
            <button
              type="button"
              role="tab"
              aria-selected={jsonTab === 'generate'}
              className={jsonTab === 'generate' ? 'active brass' : ''}
              onClick={() => setJsonTab('generate')}
            >
              <SlidersHorizontal size={13} />
              Generate JSON
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={jsonTab === 'upload'}
              className={jsonTab === 'upload' ? 'active brass' : ''}
              onClick={() => setJsonTab('upload')}
            >
              <FileUp size={13} />
              Upload JSON
            </button>
          </div>
        </div>

        {jsonTab === 'upload' ? (
          <div className="upload-dropzone">
            <FileUp size={26} style={{ color: 'var(--accent)' }} />
            <div style={{ fontWeight: 600, fontSize: 15 }}>Upload an existing JSON file</div>
            <p style={{ margin: 0, maxWidth: 460, fontSize: 13, color: 'var(--text-secondary)' }}>
              Pick your saved <code>ASF.json</code> or profile <code>.json</code> file. Time Turner reads it directly without changing the original file on disk, and preserves any extra custom fields inside.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
              <button type="button" className="btn btn-primary" onClick={handleImportJson}>
                <FileUp size={15} />
                Choose JSON file
              </button>
              {desktopMode && asfInfo && (asfInfo.globalConfigExists || asfInfo.botConfigs.length > 0) && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => onRefreshFolder(account.asfFolder || undefined, true)}
                >
                  Reload from existing folder
                </button>
              )}
            </div>

            {lastImportedName && (
              <div className="onboarding-ready-box" style={{ marginTop: 8, textAlign: 'left', maxWidth: 480, width: '100%' }}>
                <CheckCircle2 size={18} style={{ color: 'var(--ok)', flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Imported {lastImportedName}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Loaded into Time Turner. Press Review, then Save edits to JSON to use it with ArchiSteamFarm.
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setJsonTab('generate')}
                >
                  Review
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                paddingBottom: 14,
                marginBottom: 16,
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div className="segmented" role="tablist" aria-label="Generate JSON fields">
                <button
                  type="button"
                  role="tab"
                  aria-selected={generateTab === 'mandatory'}
                  className={generateTab === 'mandatory' ? 'active brass' : ''}
                  onClick={() => setGenerateTab('mandatory')}
                >
                  Mandatory
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={generateTab === 'optional'}
                  className={generateTab === 'optional' ? 'active brass' : ''}
                  onClick={() => setGenerateTab('optional')}
                >
                  Optional (Experts)
                </button>
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                {generateTab === 'mandatory'
                  ? 'Only the essentials needed to connect and save your profile.'
                  : 'Extra controls for power users — safe defaults are already set.'}
              </span>
            </div>

            {generateTab === 'mandatory' ? (
              <>
                <div className="field-grid">
                  <div className="field">
                    <label className="field-label" htmlFor="bot-name">
                      Profile name <span style={{ color: 'var(--accent)' }}>*</span>
                    </label>
                    <input
                      id="bot-name"
                      type="text"
                      className="input"
                      placeholder="MainAccount"
                      value={account.botName}
                      onChange={(e) =>
                        onChange({
                          ...settings,
                          account: { ...account, botName: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') },
                        })
                      }
                    />
                    <span className="field-hint">
                      Saves as <code>{account.botName || 'MainAccount'}.json</code>
                    </span>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="steam-login">
                      Steam login username
                    </label>
                    <input
                      id="steam-login"
                      type="text"
                      className="input"
                      placeholder="Leave blank if using phone QR sign-in"
                      value={account.steamLogin}
                      onChange={(e) =>
                        onChange({ ...settings, account: { ...account, steamLogin: e.target.value } })
                      }
                    />
                    <span className="field-hint">
                      Exact sign-in name — <strong>not</strong> your profile nickname, email, or 17-digit Steam ID.
                    </span>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="steam-pass">
                      Steam password
                    </label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        id="steam-pass"
                        type={showPassword ? 'text' : 'password'}
                        className="input"
                        placeholder="Leave blank if using phone QR sign-in"
                        value={account.steamPassword}
                        onChange={(e) =>
                          onChange({ ...settings, account: { ...account, steamPassword: e.target.value } })
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-icon"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((v) => !v)}
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                    <span className="field-hint">Stored only on your own Windows PC.</span>
                  </div>
                </div>

                <div style={{ marginTop: 14, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                  <RuleToggle
                    checked={account.rememberLogin}
                    onChange={(rememberLogin) =>
                      onChange({ ...settings, account: { ...account, rememberLogin } })
                    }
                    label="Remember my Steam login after Steam Guard approval"
                    description="Lets scheduled runs resume smoothly without asking for your phone approval every time."
                  />
                </div>
              </>
            ) : (
              <div className="field-grid">
                <div className="field">
                  <label className="field-label" htmlFor="steam-owner">
                    Your 64-bit Steam ID
                  </label>
                  <input
                    id="steam-owner"
                    type="text"
                    inputMode="numeric"
                    className="input tabular"
                    placeholder="e.g. 76561198000000000"
                    value={account.steamOwnerId}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        account: { ...account, steamOwnerId: e.target.value.replace(/\D/g, '') },
                      })
                    }
                  />
                  <span className="field-hint">
                    Used only for ArchiSteamFarm owner permissions — not for logging in.
                  </span>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="online-status">
                    How you appear to Steam friends
                  </label>
                  <select
                    id="online-status"
                    className="select"
                    value={account.onlineStatus}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        account: { ...account, onlineStatus: Number(e.target.value) as 0 | 1 | 2 | 3 | 4 | 7 },
                      })
                    }
                  >
                    <option value={1}>Online</option>
                    <option value={7}>Invisible (looks offline to friends)</option>
                    <option value={3}>Away</option>
                    <option value={2}>Busy</option>
                    <option value={4}>Snooze</option>
                    <option value={0}>Offline</option>
                  </select>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="custom-title">
                    Custom label while idling
                  </label>
                  <input
                    id="custom-title"
                    type="text"
                    className="input"
                    placeholder="Leave blank to show your real game names"
                    value={account.customGameWhileIdle}
                    onChange={(e) =>
                      onChange({ ...settings, account: { ...account, customGameWhileIdle: e.target.value } })
                    }
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="update-channel">
                    ArchiSteamFarm update channel
                  </label>
                  <select
                    id="update-channel"
                    className="select"
                    value={account.updateChannel}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        account: { ...account, updateChannel: Number(e.target.value) as 0 | 1 | 2 },
                      })
                    }
                  >
                    <option value={1}>Stable (recommended)</option>
                    <option value={2}>Pre-release</option>
                    <option value={0}>Off (no automatic checks)</option>
                  </select>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="ipc-port">
                    Local connection port
                  </label>
                  <input
                    id="ipc-port"
                    type="number"
                    className="input tabular"
                    value={account.ipcPort}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        account: { ...account, ipcPort: Number(e.target.value) || 1242 },
                      })
                    }
                  />
                  <span className="field-hint">Default is 1242 — leave as is unless you changed it.</span>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="ipc-pass">
                    Local control password
                  </label>
                  <input
                    id="ipc-pass"
                    type="password"
                    className="input"
                    placeholder="Only needed if you set one"
                    value={account.ipcPassword}
                    onChange={(e) =>
                      onChange({ ...settings, account: { ...account, ipcPassword: e.target.value } })
                    }
                  />
                </div>

                {(Object.keys(settings.extraGlobalJson).length > 0 ||
                  Object.keys(settings.extraBotJson).length > 0) && (
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    Keeping{' '}
                    <strong>
                      {Object.keys(settings.extraGlobalJson).length +
                        Object.keys(settings.extraBotJson).length}
                    </strong>{' '}
                    extra custom field(s) preserved from your existing JSON file.
                  </div>
                )}
              </div>
            )}

            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', paddingTop: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={15} style={{ color: 'var(--ok)', flexShrink: 0 }} />
              <span>
                Auto-start with Windows is turned <strong>off</strong> — Time Turner only opens when you launch it. Closing the window keeps it running quietly near your Windows clock until you manually quit.
              </span>
            </div>
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onSwitchToTechnical}>
              <Code2 size={14} />
              Inspect JSON ({Object.keys(globalJsonPreview).length + Object.keys(botJsonPreview).length} fields)
            </button>
            {jsonTab === 'generate' && desktopMode && asfInfo && (asfInfo.globalConfigExists || asfInfo.botConfigs.length > 0) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onRefreshFolder(account.asfFolder || undefined, true)}
              >
                Reload from existing files
              </button>
            )}
          </div>
          {jsonTab === 'generate' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onGenerateAndSaveJson}
            >
              <FileCheck2 size={15} />
              {asfInfo && (asfInfo.globalConfigExists || asfInfo.botConfigs.length > 0)
                ? 'Save edits to JSON'
                : 'Create JSON files'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
