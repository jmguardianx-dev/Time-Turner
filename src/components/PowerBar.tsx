import { Coffee, Power } from 'lucide-react';
import { FinishAction } from '../types';

interface PowerBarProps {
  keepAwake: boolean;
  /** Windows is being kept awake at this moment */
  awakeNow: boolean;
  finishAction: FinishAction;
  /** The games will come to an end by themselves, because of their hour limits */
  willFinish: boolean;
  onKeepAwakeChange: (on: boolean) => void;
  onFinishActionChange: (action: FinishAction) => void;
}

export function PowerBar({
  keepAwake,
  awakeNow,
  finishAction,
  willFinish,
  onKeepAwakeChange,
  onFinishActionChange,
}: PowerBarProps) {
  const waitsForever = finishAction !== 'none' && !willFinish;
  return (
    <section className="panel power-bar" aria-label="PC power options">
      <div className="power-item">
        <Coffee size={16} />
        <div>
          <div className="power-label">Keep this PC awake</div>
          <div className="power-hint">
            {awakeNow ? 'On now. The screen can still turn off.' : 'While games run. The screen can still turn off.'}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={keepAwake}
          aria-label="Keep this PC awake while games run"
          className="switch"
          onClick={() => onKeepAwakeChange(!keepAwake)}
        >
          <span className="switch-thumb" />
        </button>
      </div>

      <div className="power-item">
        <Power size={16} />
        <div>
          <label className="power-label" htmlFor="finish-action">
            When every game is done
          </label>
          <div className={`power-hint ${waitsForever ? 'warn' : ''}`}>
            {waitsForever
              ? 'Set an hour limit on every running game first.'
              : finishAction === 'none'
                ? 'Once they all reach their hour limits.'
                : 'You get 60 seconds to cancel. Resets when you close the app.'}
          </div>
        </div>
        <select
          id="finish-action"
          className="select"
          value={finishAction}
          onChange={(e) => onFinishActionChange(e.target.value as FinishAction)}
        >
          <option value="none">Do nothing</option>
          <option value="quit">Close Time Turner</option>
          <option value="sleep">Put the PC to sleep</option>
          <option value="shutdown">Shut down the PC</option>
        </select>
      </div>
    </section>
  );
}
