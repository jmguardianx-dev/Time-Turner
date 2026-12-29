import { useState } from 'react';
import { Download, Loader2, RefreshCw } from 'lucide-react';
import { openExternalLink } from '../lib/bridge';
import { UpdateInfo, checkForUpdate } from '../lib/updates';

type State = { step: 'idle' | 'checking' | 'failed' } | { step: 'done'; info: UpdateInfo };

export function UpdateCheck({ current }: { current: string }) {
  const [state, setState] = useState<State>({ step: 'idle' });

  const check = async () => {
    setState({ step: 'checking' });
    try {
      setState({ step: 'done', info: await checkForUpdate(current) });
    } catch {
      setState({ step: 'failed' });
    }
  };

  const info = state.step === 'done' ? state.info : null;
  return (
    <div className="update-check" aria-live="polite">
      {info?.newer ? (
        <button type="button" className="btn btn-primary btn-sm" onClick={() => openExternalLink(info.url)}>
          <Download size={13} />
          Get version {info.version}
        </button>
      ) : (
        <button type="button" className="btn btn-sm" onClick={check} disabled={state.step === 'checking'}>
          {state.step === 'checking' ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
          {state.step === 'checking' ? 'Checking…' : 'Check for updates'}
        </button>
      )}
      {info?.newer && <span>You have {current}. The download page opens in your browser.</span>}
      {info && !info.newer && <span>You have the latest version.</span>}
      {state.step === 'failed' && <span>Could not reach GitHub. Check your internet connection and try again.</span>}
    </div>
  );
}
