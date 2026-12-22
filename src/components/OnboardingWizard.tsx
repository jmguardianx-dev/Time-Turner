import { useState, useEffect, useRef, FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Download,
  FileJson2,
  FolderOpen,
  KeyRound,
  Loader2,
  Smartphone,
  ArrowLeft,
  Gamepad2,
  Eye,
  EyeOff,
  Compass,
} from 'lucide-react';
import { AppSettings, AsfBotSnapshot, AsfFolderInfo, PageId } from '../types';
import { isTauriEnv, pickFolder } from '../lib/bridge';
import { RuleToggle } from './Toggle';
import logoUrl from '../assets/logo.png';

interface OnboardingWizardProps {
  settings: AppSettings;
  asfInfo: AsfFolderInfo | null;
  bot: AsfBotSnapshot | null;
  logs: string[];
  connected: boolean;
  onChange: (next: AppSettings) => void;
  onRefreshFolder: (overrideFolder?: string, forceImport?: boolean) => void;
  onDownloadAsf: () => Promise<void>;
  onStartAsf: (options?: {
    forceWriteCredentials?: boolean;
    method?: 'phone' | 'password';
  }) => Promise<void>;
  onCancelConnect: () => Promise<void>;
  onSendAuthInput: (type: number, value: string, options?: { silent?: boolean }) => Promise<void>;
  onComplete: (goToPage?: PageId) => void;
  onNotify: (msg: string, level?: 'info' | 'success' | 'warn' | 'error') => void;
}

type StepNumber = 1 | 2 | 3 | 4;

function summarizeLatestLog(lines: string[]): string | null {
  for (let i = lines.length - 1; i >= 0; i--) {
    const raw = lines[i] || '';
    const lower = raw.toLowerCase();
    if (lower.includes('invalidpassword') || lower.includes('invalid login')) {
      return 'Steam rejected the username or password. Double-check your Steam login username (not display name, email, or Steam ID) and try again.';
    }
    if (lower.includes('mismatch')) {
      return 'The phone account you scanned did not match the saved username in your config file. Switch to Manual setup or clear the username first.';
    }
    if (lower.includes('headless')) {
      return 'Your existing ASF.json has Headless enabled, which turns off QR sign-in. Restart from Step 3 with Phone QR selected to update it automatically.';
    }
    if (lower.includes('ratelimit') || lower.includes('too many')) {
      return 'Steam asked for a short cooldown before trying again. You can wait or cancel and try QR sign-in.';
    }
    if (lower.includes('unable to connect') || lower.includes('timeout')) {
      return 'Steam is slow to respond or unreachable right now. You can keep waiting or cancel and retry.';
    }
    if (lower.includes('disconnected')) {
      return 'Disconnected from Steam — retrying shortly.';
    }
    const parts = raw.split('|');
    if (parts.length >= 5) {
      const msg = parts.slice(4).join(' ').trim();
      if (msg) return msg;
    }
  }
  return null;
}

export function OnboardingWizard({
  settings,
  asfInfo,
  bot,
  logs,
  connected,
  onChange,
  onRefreshFolder,
  onDownloadAsf,
  onStartAsf,
  onCancelConnect,
  onSendAuthInput,
  onComplete,
  onNotify,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<StepNumber>(1);
  const [signInMethod, setSignInMethod] = useState<'phone' | 'password'>('phone');
  const [downloading, setDownloading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [authInput, setAuthInput] = useState('');
  const [sendingInput, setSendingInput] = useState(false);
  const [qrRequested, setQrRequested] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState('');
  const autoSentQrRef = useRef<'Y' | 'N' | null>(null);

  const desktopMode = isTauriEnv();
  const { account } = settings;
  const requiredInput = bot?.RequiredInput ?? 0;
  const qrUrl = typeof bot?.QrChallengeURL === 'string' ? bot.QrChallengeURL.trim() : '';
  const isLoggedIn = Boolean(connected && bot?.IsConnectedAndLoggedOn);
  const latestReason = summarizeLatestLog(logs);

  useEffect(() => {
    if (step !== 4 || isLoggedIn || !desktopMode) {
      setElapsedSec(0);
      autoSentQrRef.current = null;
      return;
    }
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [step, isLoggedIn, desktopMode]);

  // Automatically answer ASF's QrCodeLogin (Y/N) prompt based on the user's Step 3 choice
  useEffect(() => {
    if (!desktopMode || step !== 4 || isLoggedIn || qrUrl || requiredInput !== 8) {
      return;
    }
    const desired: 'Y' | 'N' = signInMethod === 'phone' ? 'Y' : 'N';
    if (autoSentQrRef.current === desired) {
      return;
    }
    autoSentQrRef.current = desired;
    if (desired === 'Y') {
      setQrRequested(true);
    }
    onSendAuthInput(8, desired, { silent: true }).catch(() => {
      autoSentQrRef.current = null;
      setQrRequested(false);
    });
  }, [desktopMode, step, isLoggedIn, qrUrl, requiredInput, signInMethod, onSendAuthInput]);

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
            setQrError('Could not draw the QR code. Try copying the sign-in link instead.');
          }
        });
    } else {
      setQrDataUrl('');
    }
    return () => {
      cancelled = true;
    };
  }, [qrUrl]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await onDownloadAsf();
    } finally {
      setDownloading(false);
    }
  };

  const handlePickExistingFolder = async () => {
    const folder = await pickFolder();
    if (!folder) return;
    onChange({ ...settings, account: { ...account, asfFolder: folder } });
    onRefreshFolder(folder, true);
  };

  const handleConnect = async () => {
    if (signInMethod === 'password') {
      if (!account.steamLogin.trim() || !account.steamPassword) {
        onNotify('Please enter both your Steam login username and password, or switch to phone QR sign-in.', 'warn');
        return;
      }
    }
    autoSentQrRef.current = null;
    setQrRequested(signInMethod === 'phone');
    setStarting(true);
    try {
      await onStartAsf({
        forceWriteCredentials: signInMethod === 'password',
        method: signInMethod,
      });
      setStep(4);
    } finally {
      setStarting(false);
    }
  };

  const handleCancelAndBack = async () => {
    setCanceling(true);
    autoSentQrRef.current = null;
    setQrRequested(false);
    try {
      await onCancelConnect();
      setStep(3);
    } finally {
      setCanceling(false);
    }
  };

  const handleQrChoice = async (choice: 'Y' | 'N') => {
    setSendingInput(true);
    try {
      autoSentQrRef.current = choice;
      setQrRequested(choice === 'Y');
      setSignInMethod(choice === 'Y' ? 'phone' : 'password');
      await onSendAuthInput(8, choice);
    } finally {
      setSendingInput(false);
    }
  };

  const handleSubmitAuth = async (e: FormEvent) => {
    e.preventDefault();
    if (!authInput.trim()) return;
    setSendingInput(true);
    try {
      await onSendAuthInput(requiredInput, authInput.trim());
      setAuthInput('');
    } finally {
      setSendingInput(false);
    }
  };

  const inputPromptText: Record<number, { heading: string; sub: string; placeholder: string; isCode?: boolean }> = {
    1: {
      heading: 'Enter your Steam username',
      sub: 'Type the exact sign-in name you use to log in to Steam (not display name or email).',
      placeholder: 'Steam login username',
    },
    2: {
      heading: 'Save your Steam password',
      sub: 'Go back one step to save your password directly in your local settings file, then reconnect.',
      placeholder: 'Steam password',
    },
    3: {
      heading: 'Check your email for a code',
      sub: 'Enter the 5-character sign-in code Steam emailed you.',
      placeholder: '5-character code',
      isCode: true,
    },
    4: {
      heading: 'Enter your Family View PIN',
      sub: 'Enter the 4-digit PIN that unlocks your Steam account.',
      placeholder: '4-digit PIN',
      isCode: true,
    },
    5: {
      heading: 'Enter your phone code',
      sub: 'Open the Steam app on your phone, tap Steam Guard, and enter the 5-character code.',
      placeholder: 'e.g. A7K9P',
      isCode: true,
    },
    6: {
      heading: 'Enter your lock key',
      sub: 'Type the key you previously used to protect your settings.',
      placeholder: 'Protection key',
    },
  };

  return (
    <div className="onboarding-screen" role="dialog" aria-modal="true" aria-label="Time Turner setup guide">
      <div className="onboarding-backdrop-glow" aria-hidden="true" />
      <div className="onboarding-card">
        <div className="onboarding-top">
          <div className="onboarding-dots" aria-label={`Step ${step} of 4`}>
            {[1, 2, 3, 4].map((num) => (
              <span
                key={num}
                className={`onboarding-dot ${num === step ? 'active' : num < step ? 'done' : ''}`}
              />
            ))}
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }} className="tabular">
            {step === 1 ? 'Setup Guide' : `Step ${step} of 4`}
          </span>
        </div>

        {/* STEP 1 — Setup Guide choice: Guided vs Manual / own JSON */}
        {step === 1 && (
          <div className="onboarding-body">
            <div className="onboarding-hero-center">
              <img src={logoUrl} alt="Time Turner" className="onboarding-logo" />
              <h1 className="onboarding-title">Welcome to Time Turner</h1>
              <p className="onboarding-lead" style={{ textAlign: 'center' }}>
                How would you like to set up your Steam account? You can always switch later inside Account.
              </p>
            </div>

            <div className="choice-grid">
              <button
                type="button"
                className="choice-card selected"
                onClick={() => setStep(asfInfo?.installed ? 3 : 2)}
              >
                <div className="choice-icon-row">
                  <Compass size={20} style={{ color: 'var(--accent)' }} />
                  <span className="status-pill ok" style={{ fontSize: 11, padding: '1px 8px' }}>
                    Recommended
                  </span>
                </div>
                <div className="choice-title">Guided setup</div>
                <div className="choice-desc">
                  Walk through everything step by step in plain English — phone QR or password sign-in.
                </div>
              </button>

              <button
                type="button"
                className="choice-card"
                onClick={() => onComplete('account')}
              >
                <div className="choice-icon-row">
                  <FileJson2 size={20} style={{ color: 'var(--accent)' }} />
                </div>
                <div className="choice-title">Manual / own JSON</div>
                <div className="choice-desc">
                  Jump straight to uploading your existing JSON file or filling in settings yourself.
                </div>
              </button>
            </div>

            {desktopMode && asfInfo && asfInfo.installed && asfInfo.botConfigs.length > 0 && (
              <div className="onboarding-ready-box" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <CheckCircle2 size={18} style={{ color: 'var(--ok)', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      Found existing setup ({asfInfo.botConfigs[0]}.json)
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Loaded without changing your original files.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onComplete('now')}
                >
                  Open with existing setup
                </button>
              </div>
            )}

            <div style={{ textAlign: 'center', paddingTop: 2 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onComplete('now')}
              >
                Skip for now — just look around
              </button>
            </div>
          </div>
        )}

        {/* STEP 2 — Get the helper ready */}
        {step === 2 && (
          <div className="onboarding-body">
            <div>
              <h1 className="onboarding-title">Get the helper ready</h1>
              <p className="onboarding-lead" style={{ marginTop: 6 }}>
                Time Turner runs together with a free, trusted helper called <strong>ArchiSteamFarm</strong> quietly in the background.
              </p>
            </div>

            {asfInfo?.installed ? (
              <div className="onboarding-ready-box" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <CheckCircle2 size={22} style={{ color: 'var(--ok)', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {asfInfo.botConfigs.length > 0
                        ? `Found your existing setup (${asfInfo.botConfigs[0]})`
                        : 'Ready to go'}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {asfInfo.botConfigs.length > 0
                        ? 'Time Turner loaded your existing files directly without changing them.'
                        : 'ArchiSteamFarm is already installed on your PC.'}
                    </div>
                  </div>
                </div>
                {asfInfo.botConfigs.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onComplete('now')}
                  >
                    Use existing setup & open
                  </button>
                )}
              </div>
            ) : (
              <div className="onboarding-actions-stack" style={{ maxWidth: '100%' }}>
                <button
                  type="button"
                  className="btn btn-primary onboarding-cta"
                  disabled={downloading || !desktopMode}
                  onClick={handleDownload}
                >
                  {downloading ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
                  {downloading ? 'Downloading… this takes a few seconds' : 'Download automatically'}
                </button>
                <button
                  type="button"
                  className="btn onboarding-cta"
                  disabled={!desktopMode}
                  onClick={handlePickExistingFolder}
                >
                  <FolderOpen size={15} />
                  I already have it in another folder
                </button>
                {!desktopMode && (
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', textAlign: 'center' }}>
                    Automatic download works inside the Windows desktop app. You can continue to preview the next steps.
                  </div>
                )}
              </div>
            )}

            <div className="onboarding-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>
                <ArrowLeft size={14} />
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={desktopMode && !asfInfo?.installed}
                onClick={() => setStep(3)}
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {/* STEP 3 — Choose how to sign in */}
        {step === 3 && (
          <div className="onboarding-body">
            <div>
              <h1 className="onboarding-title">Connect your Steam account</h1>
              <p className="onboarding-lead" style={{ marginTop: 6 }}>
                Pick whichever way feels easiest. You only need to do this once.
              </p>
            </div>

            <div className="choice-grid">
              <button
                type="button"
                className={`choice-card ${signInMethod === 'phone' ? 'selected' : ''}`}
                onClick={() => {
                  setSignInMethod('phone');
                  onChange({
                    ...settings,
                    account: { ...account, steamLogin: '', steamPassword: '' },
                  });
                }}
              >
                <Smartphone size={20} style={{ color: 'var(--accent)' }} />
                <div className="choice-title">Scan with my phone</div>
                <div className="choice-desc">
                  Fastest and easiest — approve from your Steam mobile app without typing your password.
                </div>
              </button>

              <button
                type="button"
                className={`choice-card ${signInMethod === 'password' ? 'selected' : ''}`}
                onClick={() => setSignInMethod('password')}
              >
                <KeyRound size={20} style={{ color: 'var(--accent)' }} />
                <div className="choice-title">Use username & password</div>
                <div className="choice-desc">
                  Sign in the classic way. Everything stays saved only on your own Windows PC.
                </div>
              </button>
            </div>

            {signInMethod === 'password' && (
              <div className="field-grid">
                <div className="field">
                  <label className="field-label" htmlFor="ob-user">
                    Steam login username
                  </label>
                  <input
                    id="ob-user"
                    type="text"
                    className="input"
                    placeholder="Exact sign-in name (not display name)"
                    value={account.steamLogin}
                    onChange={(e) =>
                      onChange({ ...settings, account: { ...account, steamLogin: e.target.value } })
                    }
                  />
                  <span className="field-hint">
                    Not your profile nickname, email, or 17-digit Steam ID.
                  </span>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="ob-pass">
                    Steam password
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      id="ob-pass"
                      type={showPassword ? 'text' : 'password'}
                      className="input"
                      placeholder="Your Steam password"
                      value={account.steamPassword}
                      onChange={(e) =>
                        onChange({
                          ...settings,
                          account: { ...account, steamPassword: e.target.value },
                        })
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
                </div>
              </div>
            )}

            <div style={{ paddingTop: 4 }}>
              <RuleToggle
                checked={account.rememberLogin}
                onChange={(rememberLogin) =>
                  onChange({ ...settings, account: { ...account, rememberLogin } })
                }
                label="Keep me signed in"
                description="So you don't have to approve on your phone every time you open Time Turner."
              />
            </div>

            <div className="onboarding-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setStep(asfInfo?.installed ? 1 : 2)}
              >
                <ArrowLeft size={14} />
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={starting}
                onClick={desktopMode ? handleConnect : () => setStep(4)}
              >
                {starting ? <Loader2 size={15} className="spin" /> : null}
                {starting ? 'Starting…' : 'Connect to Steam'}
              </button>
            </div>
          </div>
        )}

        {/* STEP 4 — Live Sign-in / Done */}
        {step === 4 && (
          <div className="onboarding-body">
            {isLoggedIn ? (
              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '8px 0' }}>
                <CheckCircle2 size={44} style={{ color: 'var(--ok)' }} />
                <h1 className="onboarding-title">You're all set</h1>
                <p className="onboarding-lead">
                  {bot?.Nickname
                    ? `Signed in as ${bot.Nickname}. Ready whenever you are.`
                    : 'Your Steam account is connected and ready.'}
                </p>
                <div className="onboarding-actions-stack" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary onboarding-cta"
                    onClick={() => onComplete('games')}
                  >
                    <Gamepad2 size={15} />
                    Pick my games & hour limits
                  </button>
                  <button
                    type="button"
                    className="btn onboarding-cta"
                    onClick={() => onComplete('now')}
                  >
                    Go to Now playing
                  </button>
                </div>
              </div>
            ) : qrUrl ? (
              <>
                <div>
                  <h1 className="onboarding-title">Scan this code with Steam</h1>
                  <p className="onboarding-lead" style={{ marginTop: 6 }}>
                    1. Open the Steam app on your phone &nbsp;·&nbsp; 2. Tap Steam Guard &nbsp;·&nbsp; 3. Point your camera here.
                  </p>
                </div>
                <div className="qr-card" style={{ justifyContent: 'center' }}>
                  <div className="qr-frame">
                    {qrDataUrl ? (
                      <img src={qrDataUrl} alt="Steam Guard QR code" width={196} height={196} />
                    ) : (
                      <div style={{ width: 196, height: 196, display: 'grid', placeItems: 'center', color: '#111317', fontSize: 12, textAlign: 'center', padding: 12 }}>
                        {qrError || 'Drawing QR code…'}
                      </div>
                    )}
                  </div>
                </div>
                <div className="onboarding-footer">
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={canceling}
                    onClick={handleCancelAndBack}
                  >
                    {canceling ? 'Canceling…' : 'Cancel & go back'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={sendingInput}
                    onClick={() => handleQrChoice('N')}
                  >
                    Use password instead
                  </button>
                </div>
              </>
            ) : requiredInput === 8 ? (
              <>
                <div style={{ textAlign: 'center', padding: '10px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <Loader2 size={28} className="spin" style={{ color: 'var(--accent)' }} />
                  <h1 className="onboarding-title">
                    {signInMethod === 'phone' ? 'Requesting QR code…' : 'Signing in with your details…'}
                  </h1>
                  <p className="onboarding-lead">
                    {signInMethod === 'phone'
                      ? 'Asking Steam for a fresh QR code for your phone. This usually takes just a few seconds.'
                      : 'Skipping QR sign-in and connecting with your Steam username and password.'}
                  </p>
                </div>
                <div className="onboarding-actions-stack" style={{ maxWidth: '100%' }}>
                  <button
                    type="button"
                    className="btn btn-primary onboarding-cta"
                    disabled={sendingInput}
                    onClick={() => handleQrChoice('Y')}
                  >
                    {qrRequested ? <Loader2 size={15} className="spin" /> : <Smartphone size={15} />}
                    {qrRequested ? 'Waiting for QR code…' : 'Show QR code'}
                  </button>
                  <button
                    type="button"
                    className="btn onboarding-cta"
                    disabled={sendingInput}
                    onClick={() => handleQrChoice('N')}
                  >
                    Use username & password instead
                  </button>
                </div>
                <div className="onboarding-footer">
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={canceling}
                    onClick={handleCancelAndBack}
                  >
                    {canceling ? 'Canceling…' : 'Cancel connection'}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onComplete('now')}>
                    Finish later
                  </button>
                </div>
              </>
            ) : requiredInput === 7 ? (
              <>
                <div style={{ textAlign: 'center', padding: '12px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <Loader2 size={28} className="spin" style={{ color: 'var(--accent)' }} />
                  <h1 className="onboarding-title">Approve on your phone</h1>
                  <p className="onboarding-lead">
                    Check the Steam app on your phone and tap <strong>Approve</strong>. This screen moves on automatically.
                  </p>
                </div>
                <div className="onboarding-footer">
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={canceling}
                    onClick={handleCancelAndBack}
                  >
                    {canceling ? 'Canceling…' : 'Cancel connection'}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onComplete('now')}>
                    Finish later
                  </button>
                </div>
              </>
            ) : requiredInput !== 0 && inputPromptText[requiredInput] ? (
              <>
                <div>
                  <h1 className="onboarding-title">{inputPromptText[requiredInput].heading}</h1>
                  <p className="onboarding-lead" style={{ marginTop: 6 }}>
                    {inputPromptText[requiredInput].sub}
                  </p>
                </div>
                {requiredInput === 2 ? (
                  <div className="onboarding-actions-stack" style={{ maxWidth: '100%' }}>
                    <button
                      type="button"
                      className="btn btn-primary onboarding-cta"
                      disabled={canceling}
                      onClick={handleCancelAndBack}
                    >
                      Go back & enter password
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitAuth} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      className="input tabular"
                      style={{
                        flex: '1 1 200px',
                        letterSpacing: inputPromptText[requiredInput].isCode ? '0.14em' : undefined,
                        textTransform: inputPromptText[requiredInput].isCode ? 'uppercase' : undefined,
                      }}
                      placeholder={inputPromptText[requiredInput].placeholder}
                      value={authInput}
                      onChange={(e) => setAuthInput(e.target.value)}
                      autoFocus
                    />
                    <button type="submit" className="btn btn-primary" disabled={sendingInput || !authInput.trim()}>
                      {sendingInput ? 'Sending…' : 'Continue'}
                    </button>
                  </form>
                )}
                <div className="onboarding-footer">
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={canceling}
                    onClick={handleCancelAndBack}
                  >
                    {canceling ? 'Canceling…' : 'Cancel connection'}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onComplete('now')}>
                    Finish later
                  </button>
                </div>
              </>
            ) : (
              <>
                <div style={{ textAlign: 'center', padding: '14px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <Loader2 size={28} className="spin" style={{ color: 'var(--accent)' }} />
                  <h1 className="onboarding-title">
                    {desktopMode ? 'Connecting to Steam…' : 'Preview complete'}
                  </h1>
                  <p className="onboarding-lead">
                    {desktopMode
                      ? `Waiting for Steam (${elapsedSec}s elapsed). If Steam needs your QR scan or phone code, it will appear right here.`
                      : 'In the Windows app, your Steam QR code or approval screen appears here automatically.'}
                  </p>
                  {desktopMode && latestReason && (
                    <div
                      style={{
                        marginTop: 4,
                        padding: '9px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border)',
                        fontSize: 12.5,
                        color: 'var(--text-secondary)',
                        maxWidth: '100%',
                        wordBreak: 'break-word',
                      }}
                    >
                      {latestReason}
                    </div>
                  )}
                  {desktopMode && elapsedSec >= 20 && (
                    <div style={{ fontSize: 12, color: 'var(--warn)', maxWidth: 400 }}>
                      Taking longer than usual? You can cancel below to double-check your Steam login username or switch to phone QR sign-in.
                    </div>
                  )}
                </div>
                <div className="onboarding-footer">
                  {desktopMode ? (
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={canceling}
                      onClick={handleCancelAndBack}
                    >
                      {canceling ? 'Canceling…' : 'Cancel connection'}
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost" onClick={() => setStep(3)}>
                      <ArrowLeft size={14} />
                      Back
                    </button>
                  )}
                  <button type="button" className="btn btn-primary" onClick={() => onComplete('now')}>
                    Open Time Turner
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
