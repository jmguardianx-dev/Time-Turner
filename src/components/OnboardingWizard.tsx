import { useState } from 'react';
import {
  ArrowLeft,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Gamepad2,
  KeyRound,
  Loader2,
  Smartphone,
} from 'lucide-react';
import { AppSettings, AsfBotSnapshot, AsfFolderInfo, PageId } from '../types';
import { isTauriEnv, pickFolder } from '../lib/bridge';
import { SignInMethod } from '../lib/config';
import { SignInState } from '../lib/signin';
import { AccountBadge } from './AccountBadge';
import { ConfigSummary } from './ConfigSummary';
import { SignInPanel } from './SignInPanel';
import { RuleToggle } from './Toggle';
import logoUrl from '../assets/logo.png';

interface OnboardingWizardProps {
  settings: AppSettings;
  asfInfo: AsfFolderInfo | null;
  configProblems: string[];
  lookingUpNames: boolean;
  signIn: SignInState;
  bot: AsfBotSnapshot | null;
  accountName: string;
  onChange: (next: AppSettings) => void;
  onRefreshFolder: (overrideFolder?: string, forceImport?: boolean) => Promise<void>;
  onSelectBot: (name: string) => void;
  onDownloadAsf: () => Promise<boolean>;
  onConnect: (method?: SignInMethod) => Promise<boolean>;
  onCancelConnect: () => Promise<void>;
  onSendAuthInput: (type: number, value: string) => Promise<boolean>;
  onUseCodeInstead: () => Promise<void>;
  onNotify: (msg: string, level?: 'info' | 'success' | 'warn' | 'error') => void;
  /** finished = never open the guide by itself again */
  onClose: (finished: boolean, goToPage?: PageId) => void;
}

type Step = 'found' | 'helper' | 'method' | 'live';

export function OnboardingWizard({
  settings,
  asfInfo,
  configProblems,
  lookingUpNames,
  signIn,
  bot,
  accountName,
  onChange,
  onRefreshFolder,
  onSelectBot,
  onDownloadAsf,
  onConnect,
  onCancelConnect,
  onSendAuthInput,
  onUseCodeInstead,
  onNotify,
  onClose,
}: OnboardingWizardProps) {
  const desktopMode = isTauriEnv();
  const { account } = settings;
  const installed = Boolean(asfInfo?.installed);
  const hasExisting = Boolean(asfInfo && asfInfo.botConfigs.length > 0);

  // Existing files are used as they are: no question about how to set things up
  const [step, setStep] = useState<Step>(hasExisting ? 'found' : 'helper');
  const [method, setMethod] = useState<SignInMethod>('phone');
  const [lastAttempt, setLastAttempt] = useState<SignInMethod | undefined>(undefined);
  const [busy, setBusy] = useState<'' | 'download' | 'connect' | 'cancel'>('');
  const [showPassword, setShowPassword] = useState(false);

  const connected = signIn.phase === 'connected';
  const stepNumber = step === 'live' ? 3 : step === 'method' ? 2 : 1;

  const run = async (what: 'download' | 'connect' | 'cancel', action: () => Promise<void>) => {
    setBusy(what);
    try {
      await action();
    } finally {
      setBusy('');
    }
  };

  const connect = (how?: SignInMethod) =>
    run('connect', async () => {
      if (how === 'password' && (!account.steamLogin.trim() || !account.steamPassword)) {
        onNotify('Enter both your Steam login name and password.', 'warn');
        return;
      }
      if (!installed && !(await onDownloadAsf())) return;
      setLastAttempt(how);
      if (await onConnect(how)) setStep('live');
    });

  const cancel = (goTo: Step) =>
    run('cancel', async () => {
      await onCancelConnect();
      setStep(goTo);
    });

  const chooseFolder = async () => {
    const folder = await pickFolder();
    if (!folder) return;
    await onRefreshFolder(folder, true);
    setStep('helper');
  };

  return (
    <div className="onboarding-screen" role="dialog" aria-modal="true" aria-label="Time Turner setup guide">
      <div className="onboarding-backdrop-glow" aria-hidden="true" />
      <div className="onboarding-card">
        <div className="onboarding-top">
          <div className="onboarding-dots" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span key={n} className={`onboarding-dot ${n === stepNumber ? 'active' : n < stepNumber ? 'done' : ''}`} />
            ))}
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }} className="tabular">
            Step {stepNumber} of 3
          </span>
        </div>

        {step === 'found' && asfInfo && (
          <div className="onboarding-body">
            <div>
              <h1 className="onboarding-title">Your setup is already here</h1>
              <p className="onboarding-lead" style={{ marginTop: 6 }}>
                Time Turner read your existing ArchiSteamFarm files. Check that this looks right, then connect.
              </p>
            </div>
            <ConfigSummary
              settings={settings}
              asfInfo={asfInfo}
              problems={configProblems}
              lookingUpNames={lookingUpNames}
              onSelectBot={onSelectBot}
            />
            <div className="onboarding-actions-stack" style={{ maxWidth: '100%' }}>
              <button
                type="button"
                className="btn btn-primary onboarding-cta"
                disabled={busy !== '' || configProblems.length > 0}
                onClick={() => connect()}
              >
                {busy && <Loader2 size={16} className="spin" />}
                {busy ? (installed ? 'Connecting…' : 'Downloading ArchiSteamFarm…') : 'Connect with this setup'}
              </button>
            </div>
            <div className="onboarding-footer">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep('method')}>
                Use another Steam account
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={chooseFolder}>
                Choose another folder
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onClose(false, 'now')}>
                Not now
              </button>
            </div>
          </div>
        )}

        {step === 'helper' && (
          <div className="onboarding-body">
            <div className="onboarding-hero-center">
              <img src={logoUrl} alt="" className="onboarding-logo" />
              <h1 className="onboarding-title">Welcome to Time Turner</h1>
              <p className="onboarding-lead">
                {installed
                  ? 'ArchiSteamFarm is installed. Next, connect your Steam account.'
                  : 'First, get ArchiSteamFarm: the free program that talks to Steam. It runs quietly in the background.'}
              </p>
            </div>

            <div className="onboarding-actions-stack" style={{ alignSelf: 'center' }}>
              {installed || !desktopMode ? (
                <button
                  type="button"
                  className="btn btn-primary onboarding-cta"
                  onClick={() => setStep(hasExisting ? 'found' : 'method')}
                >
                  Continue
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary onboarding-cta"
                    disabled={busy !== ''}
                    onClick={() =>
                      run('download', async () => {
                        if (await onDownloadAsf()) setStep('method');
                      })
                    }
                  >
                    {busy === 'download' ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
                    {busy === 'download' ? 'Downloading…' : 'Download ArchiSteamFarm'}
                  </button>
                  <button type="button" className="btn onboarding-cta" disabled={busy !== ''} onClick={chooseFolder}>
                    <FolderOpen size={15} />
                    I already have it in a folder
                  </button>
                </>
              )}
            </div>

            <div className="onboarding-footer">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onClose(true, 'account')}>
                Set up by hand instead
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onClose(false, 'now')}>
                Not now
              </button>
            </div>
          </div>
        )}

        {step === 'method' && (
          <div className="onboarding-body">
            <div>
              <h1 className="onboarding-title">Connect your Steam account</h1>
              <p className="onboarding-lead" style={{ marginTop: 6 }}>
                Choose how to sign in. You only need to do this once.
              </p>
            </div>

            <div className="choice-grid">
              <button
                type="button"
                aria-pressed={method === 'phone'}
                className={`choice-card ${method === 'phone' ? 'selected' : ''}`}
                onClick={() => setMethod('phone')}
              >
                <Smartphone size={20} style={{ color: 'var(--accent)' }} />
                <div className="choice-title">Scan with my phone</div>
                <div className="choice-desc">Scan a code with the Steam app. No password needed.</div>
              </button>
              <button
                type="button"
                aria-pressed={method === 'password'}
                className={`choice-card ${method === 'password' ? 'selected' : ''}`}
                onClick={() => setMethod('password')}
              >
                <KeyRound size={20} style={{ color: 'var(--accent)' }} />
                <div className="choice-title">Login name and password</div>
                <div className="choice-desc">Saved only on this PC, in ArchiSteamFarm's settings file.</div>
              </button>
            </div>

            {method === 'password' && (
              <div className="field-grid">
                <div className="field">
                  <label className="field-label" htmlFor="ob-user">
                    Steam login name
                  </label>
                  <input
                    id="ob-user"
                    type="text"
                    className="input"
                    autoComplete="off"
                    value={account.steamLogin}
                    onChange={(e) => onChange({ ...settings, account: { ...account, steamLogin: e.target.value } })}
                  />
                  <span className="field-hint">Not your nickname or email address.</span>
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
                      autoComplete="off"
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
                </div>
              </div>
            )}

            <RuleToggle
              checked={account.rememberLogin}
              onChange={(rememberLogin) => onChange({ ...settings, account: { ...account, rememberLogin } })}
              label="Keep me signed in"
              description="Otherwise Steam asks for approval every time."
            />

            <div className="onboarding-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setStep(hasExisting ? 'found' : 'helper')}>
                <ArrowLeft size={14} />
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy !== '' || !desktopMode}
                title={desktopMode ? undefined : 'Available in the Windows app'}
                onClick={() => connect(method)}
              >
                {busy && <Loader2 size={15} className="spin" />}
                {busy ? 'Starting…' : 'Connect to Steam'}
              </button>
            </div>
          </div>
        )}

        {step === 'live' &&
          (connected ? (
            <div className="onboarding-body">
              <div>
                <h1 className="onboarding-title">You're connected</h1>
                <p className="onboarding-lead" style={{ marginTop: 6 }}>
                  This is the Steam account Time Turner is using.
                </p>
              </div>
              <AccountBadge settings={settings} bot={bot} signIn={signIn} accountName={accountName} />

              {account.rememberLogin && !account.steamLogin && <LoginNameForm settings={settings} onChange={onChange} />}

              {asfInfo && settings.configSync.gameIds.length > 0 && (
                <ConfigSummary
                  settings={settings}
                  asfInfo={asfInfo}
                  problems={configProblems}
                  lookingUpNames={lookingUpNames}
                  onSelectBot={onSelectBot}
                />
              )}

              <div className="onboarding-actions-stack" style={{ maxWidth: '100%' }}>
                <button
                  type="button"
                  className="btn btn-primary onboarding-cta"
                  onClick={() => onClose(true, settings.games.length > 0 ? 'now' : 'games')}
                >
                  <Gamepad2 size={15} />
                  {settings.games.length > 0 ? 'Go to my games' : 'Choose my games'}
                </button>
              </div>
            </div>
          ) : (
            <div className="onboarding-body">
              <SignInPanel
                signIn={signIn}
                onSendAuthInput={onSendAuthInput}
                onUseCodeInstead={onUseCodeInstead}
                onNotify={onNotify}
              />
              <div className="onboarding-footer">
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={busy !== ''}
                  onClick={() => cancel(lastAttempt || !hasExisting ? 'method' : 'found')}
                >
                  <ArrowLeft size={14} />
                  {busy === 'cancel' ? 'Stopping…' : 'Cancel'}
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(signIn.phase === 'qr' || (signIn.phase === 'failed' && !lastAttempt)) && (
                    <button
                      type="button"
                      className="btn"
                      disabled={busy !== ''}
                      onClick={() => {
                        setMethod(signIn.phase === 'qr' ? 'password' : 'phone');
                        cancel('method');
                      }}
                    >
                      {signIn.phase === 'qr' ? 'Use password instead' : 'Sign in again'}
                    </button>
                  )}
                  {(signIn.phase === 'failed' || signIn.phase === 'stopped') && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy !== ''}
                      onClick={() => connect(lastAttempt)}
                    >
                      {busy === 'connect' ? 'Starting…' : 'Try again'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}

/** Phone sign-in does not reveal the login name, but ArchiSteamFarm needs it to reuse the session. */
export function LoginNameForm({ settings, onChange }: { settings: AppSettings; onChange: (next: AppSettings) => void }) {
  const [name, setName] = useState('');
  return (
    <form
      className="login-name-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onChange({ ...settings, account: { ...settings.account, steamLogin: name.trim() } });
      }}
    >
      <label className="field-label" htmlFor="login-name">
        One last thing: your Steam login name
      </label>
      <span className="field-hint">
        Needed to sign you in automatically next time. It is the name you type to sign in, not your nickname.
      </span>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          id="login-name"
          type="text"
          className="input"
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn" disabled={!name.trim()}>
          Save
        </button>
      </div>
    </form>
  );
}
