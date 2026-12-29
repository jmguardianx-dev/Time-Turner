import { useEffect, useRef, useState } from 'react';
import { FinishAction } from '../types';

interface FinishCountdownProps {
  action: Exclude<FinishAction, 'none'>;
  /** Moment (in ms) when the action runs unless it is cancelled */
  deadline: number;
  onNow: () => void;
  onCancel: () => void;
}

const TEXT = {
  quit: { title: 'Closing Time Turner', now: 'Close now' },
  sleep: { title: 'Putting this PC to sleep', now: 'Sleep now' },
  shutdown: { title: 'Shutting down this PC', now: 'Shut down now' },
};

export function FinishCountdown({ action, deadline, onNow, onCancel }: FinishCountdownProps) {
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  const onNowRef = useRef(onNow);
  onNowRef.current = onNow;

  useEffect(() => {
    // Compares with the clock, because Windows slows timers down while the window is hidden
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) {
        clearInterval(timer);
        onNowRef.current();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [deadline]);

  return (
    <div className="overlay">
      <div className="overlay-box countdown-box" role="alertdialog" aria-labelledby="countdown-title">
        <h2 id="countdown-title" className="panel-title">{TEXT[action].title}</h2>
        <div className="countdown-number">{left}</div>
        <p className="panel-desc">
          Every game has reached its hour limit.
          {action === 'shutdown' && ' Save anything you have open in other programs.'}
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-primary" onClick={onCancel} autoFocus>
            Cancel
          </button>
          <button type="button" className="btn" onClick={onNow}>
            {TEXT[action].now}
          </button>
        </div>
      </div>
    </div>
  );
}
