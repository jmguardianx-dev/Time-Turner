import { useState, useEffect, FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  FolderOpen,
  Download,
  Play,
  Square,
  FileUp,
  FileCheck2,
  Smartphone,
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
  isTauriEnv,
  pickAndReadJson,
  pickFolder,
} from '../lib/bridge';
import { RuleToggle } from './Toggle';

interface AccountSetupPageProps {
  settings: AppSettings;
  asfInfo: AsfFolderInfo | null;
  bot: AsfBotSnapshot | null;
  connected: boolean;
  onChange: (next: AppSettings) => void;
  onRefreshFolder: (overrideFolder?: string, forceImport?: boolean) => void;
  onDownloadAsf: () => Promise<void>;
  onGenerateAndSaveJson: () => Promise<void>;
  onStartAsf: () => Promise<void>;
  onStopAsf: () => Promise<void>;
  onSendAuthInput: (type: number, value: string) => Promise<void>;
  onNotify: (msg: string, level?: 'info' | 'success' | 'warn' | 'error') => void;
  onSwitchToTechnical: () => void;
  onOpenWizard: () => void;
}

const INPUT_LABELS: Record<number, { title: string; hint: string; placeholder: string; isCode?: boolean }> = {
  1: {
    title: 'Steam username required',
    hint: 'Enter the Steam login name for your account.',
    placeholder: 'Your Steam login name',
  },
  2: {
    title: 'Steam password required',
    hint: 'Your password is sent directly to ArchiSteamFarm on your own computer.',
    placeholder: 'Your Steam password',
  },
  3: {
    title: 'Email Steam Guard code required',
    hint: 'Check your email inbox for the 5-character code from Steam.',
    placeholder: '5-character code',
    isCode: true,
  },
  4: {
    title: 'Steam Family View PIN required',
    hint: 'Enter your 4-digit Family View PIN.',
    placeholder: '4-digit PIN',
    isCode: true,
  },
  5: {
    title: 'Phone Steam Guard code required',
    hint: 'Open the Steam app on your phone, tap Steam Guard, and enter the 5-character code shown.',
    placeholder: 'e.g. A7K9P',
    isCode: true,
  },
  6: {
    title: 'Encryption key required',
    hint: 'Enter the ArchiSteamFarm encryption key you configured earlier.',
    placeholder: 'Encryption key',
  },
  7: {
    title: 'Approve sign-in on your phone',
    hint: 'Open the Steam mobile app on your phone and tap Approve on the sign-in notification. This screen clears automatically once approved.',
    placeholder: '',
  },
  8: {
    title: 'Scan QR code with your Steam mobile app',
    hint: 'Open the Steam app on your phone → Steam Guard → scan the code below to sign in securely without typing your password.',
    placeholder: '',
  },
};

export function AccountSetupPage({
  settings,
  asfInfo,
  bot,
  connected,
  onChange,
  onRefreshFolder,
  onDownloadAsf,
  onGenerateAndSaveJson,
  onStartAsf,
  onStopAsf,
  onSendAuthInput,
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
  const [authValue, setAuthValue] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [qrRequested, setQrRequested] = useState(false);

  const { account } = settings;
  const requiredInput = bot?.RequiredInput ?? 0;
  const qrUrl = typeof bot?.QrChallengeURL === 'string' ? bot.QrChallengeURL.trim() : '';
  const showAuthCard = requiredInput !== 0 || Boolean(qrUrl);
  const authInfo = INPUT_LABELS[requiredInput] || (qrUrl ? INPUT_LABELS[8] : undefined);

  useEffect(() => {
    let cancelled = false;
    setQrError('');
    if (qrUrl) {
      setQrRequested(false);
      QRCode.toDataURL(qrUrl, {
        width: 210,
        margin: 2,
        color: { dark: '#111317', light: '#FFFFFF' },
      })
        .then((url) => {
          if (!cancelled) setQrDataUrl(url);
        })
        .catch(() => {
          if (!cancelled) {
            setQrDataUrl('');
            setQrError('Could not draw the QR code image. You can still open the sign-in link below.');
          }
        });
    } else {
      setQrDataUrl('');
    }
    return () => {
      cancelled = true;
    };
  }, [qrUrl]);

  useEffect(() => {
    if (requiredInput !== 8 && !qrUrl) {
      setQrRequested(false);
    }
  }, [requiredInput, qrUrl]);

  const handleQrChoice = async (choice: 'Y' | 'N') => {
    setBusyAction(true);
    try {
      if (choice === 'Y') {
        setQrRequested(true);
      } else {
        setQrRequested(false);
      }
      await onSendAuthInput(8, choice);
    } finally {
      setBusyAction(false);
    }
  };

  const handleChooseFolder = async () => {
    const folder = await pickFolder();
    if (!folder) return;
    onChange({ ...settings, account: { ...account, asfFolder: folder } });
    onRefreshFolder(folder, true);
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
    const picked = await pickAndReadJson();
    if (!picked) return;
    try {
      const parsed = JSON.parse(picked.content);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        onNotify('That file does not look like an ArchiSteamFarm JSON settings file.', 'error');
        return;
      }

      const lower = picked.name.toLowerCase();
      if (lower === 'asf.json' || 'AutoRestart' in parsed || 'IPC' in parsed || 'FarmingDelay' in parsed) {
        const next = applyImportedGlobalJson(settings, parsed as Record<string, unknown>);
        onChange(next);
        setLastImportedName(picked.name);
        onNotify(`Imported global settings from ${picked.name}.`, 'success');
      } else {
        const botName = picked.name.replace(/\.json$/i, '');
        const next = applyImportedBotJson(settings, parsed as Record<string, unknown>, botName);
        onChange(next);
        setLastImportedName(picked.name);
        onNotify(`Imported account settings from ${picked.name}.`, 'success');
      }
    } catch {
      onNotify('Could not read that JSON file — please check that it is valid JSON.', 'error');
    }
  };

  const handleSubmitAuth = async (e: FormEvent) => {
    e.preventDefault();
    if (!authValue.trim()) return;
    setBusyAction(true);
    try {
      await onSendAuthInput(requiredInput, authValue.trim());
      setAuthValue('');
    } finally {
      setBusyAction(false);
    }
  };

  const globalJsonPreview = buildGlobalConfigObject(settings);
  const botJsonPreview = buildBotConfigObject(settings);
  const desktopMode = isTauriEnv();

  return (
    <div className="page-wrap">
      {showAuthCard && authInfo && (
        <section className="panel" style={{ borderColor: 'rgba(208, 162, 76, 0.5)' }}>
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Smartphone size={20} style={{ color: 'var(--warn)' }} />
              <div>
                <h2 className="panel-title">
                  {qrUrl
                    ? 'Scan QR code with your Steam mobile app'
                    : requiredInput === 8
                      ? 'How would you like to sign in?'
                      : authInfo.title}
                </h2>
                <p className="panel-desc">
                  {qrUrl
                    ? 'Open the Steam app on your phone → Steam Guard → scan the code below. Time Turner connects automatically once approved.'
                    : requiredInput === 8
                      ? 'ArchiSteamFarm is ready to sign in with a Steam mobile QR code — or you can sign in with your username and password.'
                      : authInfo.hint}
                </p>
              </div>
            </div>
            <span className="status-pill warn">Action needed</span>
          </div>

          {qrUrl ? (
            <div className="qr-card">
              <div className="qr-frame">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Steam Guard QR code" width={196} height={196} />
                ) : (
                  <div style={{ width: 196, height: 196, display: 'grid', placeItems: 'center', color: '#111317', fontSize: 12, textAlign: 'center', padding: 12 }}>
                    {qrError || 'Drawing QR code…'}
                  </div>
                )}
              </div>
              <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 600 }}>
                  Scan with the Steam app on your phone
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                  Once you tap Approve on your phone, this window clears automatically and Time Turner remembers your session (if enabled below).
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(qrUrl).then(
                        () => onNotify('Copied Steam QR sign-in link.', 'success'),
                        () => {}
                      );
                    }}
                  >
                    Copy sign-in link
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busyAction}
                    onClick={() => handleQrChoice('N')}
                  >
                    Cancel & use password
                  </button>
                </div>
              </div>
            </div>
          ) : requiredInput === 8 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {qrRequested && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <Loader2 size={15} className="spin" />
                  <span>Requesting QR code from Steam — it should appear here in a few seconds…</span>
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busyAction}
                  onClick={() => handleQrChoice('Y')}
                >
                  {qrRequested ? <Loader2 size={15} className="spin" /> : <Smartphone size={15} />}
                  {qrRequested ? 'Waiting for QR code…' : 'Show QR code'}
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busyAction}
                  onClick={() => handleQrChoice('N')}
                >
                  Use username & password instead
                </button>
              </div>
            </div>
          ) : requiredInput === 7 ? (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', padding: '6px 0' }}>
              Waiting for confirmation from your Steam mobile app…
            </div>
          ) : (
            <form onSubmit={handleSubmitAuth} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                type={requiredInput === 2 ? 'password' : 'text'}
                className="input tabular"
                style={{
                  maxWidth: 280,
                  letterSpacing: authInfo.isCode ? '0.14em' : undefined,
                  textTransform: authInfo.isCode ? 'uppercase' : undefined,
                }}
                placeholder={authInfo.placeholder}
                value={authValue}
                onChange={(e) => setAuthValue(e.target.value)}
                autoFocus
              />
              <button type="submit" className="btn btn-primary" disabled={busyAction || !authValue.trim()}>
                {busyAction ? 'Sending…' : 'Submit to Steam'}
              </button>
            </form>
          )}
        </section>
      )}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">1. ArchiSteamFarm engine</h2>
            <p className="panel-desc">
              Time Turner runs the official ArchiSteamFarm program silently behind the scenes with the black terminal window hidden.
            </p>
          </div>
          <span className={`status-pill ${connected ? 'ok' : asfInfo?.installed ? 'neutral' : 'warn'}`}>
            {connected
              ? 'Connected'
              : asfInfo?.processRunning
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
            {downloading ? <Loader2 size={15} /> : <Download size={15} />}
            {downloading ? 'Downloading…' : asfInfo?.installed ? 'Update ArchiSteamFarm' : 'Download latest ArchiSteamFarm'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onStartAsf}
            disabled={!desktopMode || !asfInfo?.installed}
          >
            <Play size={15} />
            Start quietly
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={onStopAsf}
            disabled={!desktopMode || (!connected && !asfInfo?.processRunning)}
          >
            <Square size={14} />
            Stop engine
          </button>
        </div>
      </section>

      <section className="panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Sparkles size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <div>
            <h2 className="panel-title">Prefer a guided setup?</h2>
            <p className="panel-desc">
              Walk through setting up your Steam account step by step in plain English.
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={onOpenWizard}>
          Open setup guide
        </button>
      </section>

      <section className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <h2 className="panel-title">2. JSON settings</h2>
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
                    Ready to use. Switch to Generate JSON if you want to edit fields, or open Technical view to inspect the raw file.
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
