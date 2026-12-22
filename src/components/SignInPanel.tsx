import { FormEvent, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, Loader2, Smartphone } from 'lucide-react';
import { INPUT_PROMPTS, SignInState } from '../lib/signin';

interface SignInPanelProps {
  signIn: SignInState;
  onSendAuthInput: (type: number, value: string) => Promise<boolean>;
  onUseCodeInstead: () => Promise<void>;
  onNotify: (msg: string, level?: 'info' | 'success' | 'warn' | 'error') => void;
}

/** Shows the one thing needed to finish signing in. Shared by the setup guide and the Account page. */
export function SignInPanel({ signIn, onSendAuthInput, onUseCodeInstead, onNotify }: SignInPanelProps) {
  const [qrImage, setQrImage] = useState('');
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const { phase, qrUrl, inputType, message } = signIn;
  const prompt = INPUT_PROMPTS[inputType];

  useEffect(() => {
    let cancelled = false;
    setQrImage('');
    if (!qrUrl) return;
    QRCode.toDataURL(qrUrl, { width: 420, margin: 2, color: { dark: '#111317', light: '#FFFFFF' } })
      .then((url) => !cancelled && setQrImage(url))
      .catch(() => onNotify('Could not draw the QR code. Use "Copy sign-in link" instead.', 'error'));
    return () => {
      cancelled = true;
    };
  }, [qrUrl, onNotify]);

  useEffect(() => {
    setValue('');
    setSeconds(0);
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [phase, inputType]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = prompt?.clean(value);
    if (!cleaned) return;
    setSending(true);
    try {
      if (await onSendAuthInput(inputType, cleaned)) setValue('');
      else onNotify('Steam had already moved on. Check what it asks for now.', 'info');
    } finally {
      setSending(false);
    }
  };

  if (phase === 'qr') {
    return (
      <div className="signin-panel">
        <h3 className="signin-title">Scan this code with your phone</h3>
        <ol className="signin-steps">
          <li>Open the Steam app on your phone.</li>
          <li>Tap the Steam Guard shield.</li>
          <li>Point the camera at this code and approve.</li>
        </ol>
        <div className="qr-frame">
          {qrImage ? (
            <img src={qrImage} alt="Steam sign-in QR code" width={208} height={208} />
          ) : (
            <div className="qr-placeholder">Drawing QR code…</div>
          )}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() =>
            navigator.clipboard.writeText(qrUrl).then(
              () => onNotify('Copied the sign-in link.', 'success'),
              () => onNotify('Could not copy the link.', 'error')
            )
          }
        >
          Copy sign-in link
        </button>
      </div>
    );
  }

  if (phase === 'phone') {
    return (
      <div className="signin-panel" role="status">
        <Smartphone size={30} style={{ color: 'var(--accent)' }} />
        <h3 className="signin-title">Approve on your phone</h3>
        <p className="signin-text">
          Steam sent a sign-in request to the Steam app on your phone. Open it and tap <strong>Approve</strong>. This
          screen moves on by itself.
        </p>
        <button type="button" className="btn btn-sm" onClick={onUseCodeInstead}>
          Nothing arrived — enter a code instead
        </button>
      </div>
    );
  }

  if (phase === 'input' && prompt) {
    return (
      <form className="signin-panel" onSubmit={submit}>
        <h3 className="signin-title">{prompt.heading}</h3>
        <p className="signin-text">{prompt.hint}</p>
        {message && (
          <p className="signin-problem">
            <AlertTriangle size={15} />
            {message}
          </p>
        )}
        <div className="signin-form">
          <input
            type={prompt.secret ? 'password' : 'text'}
            className="input"
            aria-label={prompt.heading}
            placeholder={prompt.placeholder}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoFocus
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !prompt.clean(value)}>
            {sending ? 'Sending…' : 'Continue'}
          </button>
        </div>
      </form>
    );
  }

  if (phase === 'failed') {
    return (
      <div className="signin-panel" role="alert">
        <AlertTriangle size={30} style={{ color: 'var(--danger)' }} />
        <h3 className="signin-title">Not connected</h3>
        <p className="signin-text">{message}</p>
      </div>
    );
  }

  return (
    <div className="signin-panel" role="status">
      <Loader2 size={28} className="spin" style={{ color: 'var(--accent)' }} />
      <h3 className="signin-title">{phase === 'connecting' ? 'Signing in to Steam…' : 'Starting ArchiSteamFarm…'}</h3>
      <p className="signin-text">
        {message ||
          (seconds < 25
            ? 'This usually takes a few seconds.'
            : `Still working (${seconds}s). The first start can take up to a minute.`)}
      </p>
    </div>
  );
}
