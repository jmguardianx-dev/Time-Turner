import { AppSettings } from '../types';
import { evaluateSchedule, formatTime12h } from '../lib/defaults';
import { RuleToggle } from './Toggle';

interface RulesSchedulePageProps {
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  onSaveAndApply: () => void;
}

const DAY_LABELS = [
  { idx: 0, short: 'Sun' },
  { idx: 1, short: 'Mon' },
  { idx: 2, short: 'Tue' },
  { idx: 3, short: 'Wed' },
  { idx: 4, short: 'Thu' },
  { idx: 5, short: 'Fri' },
  { idx: 6, short: 'Sat' },
];

function timeToPercent(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (((h || 0) * 60 + (m || 0)) / 1440) * 100;
}

export function RulesSchedulePage({
  settings,
  onChange,
  onSaveAndApply,
}: RulesSchedulePageProps) {
  const { schedule, safety, trading, errors, limits } = settings;
  const evalResult = evaluateSchedule(schedule);
  const now = new Date();
  const nowPct = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100;

  const startPct = timeToPercent(schedule.startTime);
  const endPct = timeToPercent(schedule.endTime);

  const toggleDay = (dayIdx: number) => {
    const exists = schedule.days.includes(dayIdx);
    const days = exists
      ? schedule.days.filter((d) => d !== dayIdx)
      : [...schedule.days, dayIdx].sort((a, b) => a - b);
    onChange({ ...settings, schedule: { ...schedule, days } });
  };

  return (
    <div className="page-wrap">
      <section className="panel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <h2 className="panel-title">Mode & hour-limit behavior</h2>
            <p className="panel-desc">
              Choose what Time Turner runs and what happens when one of your games reaches its hour target.
            </p>
          </div>
          <div className="segmented" role="group" aria-label="Running mode">
            <button
              type="button"
              className={settings.mode === 'both' ? 'active brass' : ''}
              onClick={() => onChange({ ...settings, mode: 'both' })}
            >
              Both cards & games
            </button>
            <button
              type="button"
              className={settings.mode === 'chosen' ? 'active brass' : ''}
              onClick={() => onChange({ ...settings, mode: 'chosen' })}
            >
              Chosen games only
            </button>
            <button
              type="button"
              className={settings.mode === 'cards' ? 'active brass' : ''}
              onClick={() => onChange({ ...settings, mode: 'cards' })}
            >
              Trading cards only
            </button>
          </div>
        </div>

        {settings.mode === 'both' && (
          <div style={{ marginTop: 14, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <RuleToggle
              checked={settings.runCardsAndGamesTogether}
              onChange={(runCardsAndGamesTogether) =>
                onChange({ ...settings, runCardsAndGamesTogether })
              }
              label="Run trading card games and chosen playtime games at the exact same time"
              description="Combines both lists into one Steam session (up to 32 games total). Note: Steam sometimes drops trading cards a bit slower when many games run together — turn this off if you prefer cards first, then playtime."
            />
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Time schedule</h2>
            <p className="panel-desc">{evalResult.reason}</p>
          </div>
          <span className={`status-pill ${schedule.enabled ? (evalResult.allowed ? 'ok' : 'warn') : 'neutral'}`}>
            {schedule.enabled ? (evalResult.allowed ? 'Active window' : 'Quiet hours') : 'Off'}
          </span>
        </div>

        <RuleToggle
          checked={schedule.enabled}
          onChange={(enabled) => onChange({ ...settings, schedule: { ...schedule, enabled } })}
          label="Only run during specific days and hours"
          description="Outside these hours, Time Turner pauses your games automatically and resumes when your next window opens."
        />

        {schedule.enabled && (
          <div style={{ paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field">
              <span className="field-label">Active days</span>
              <div className="day-pills">
                {DAY_LABELS.map((d) => (
                  <button
                    key={d.idx}
                    type="button"
                    className={`day-pill ${schedule.days.includes(d.idx) ? 'active' : ''}`}
                    onClick={() => toggleDay(d.idx)}
                  >
                    {d.short}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-grid">
              <div className="field">
                <label className="field-label" htmlFor="sched-start">
                  Start time ({formatTime12h(schedule.startTime)})
                </label>
                <input
                  id="sched-start"
                  type="time"
                  className="input tabular"
                  value={schedule.startTime}
                  onChange={(e) =>
                    onChange({ ...settings, schedule: { ...schedule, startTime: e.target.value } })
                  }
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sched-end">
                  Stop time ({formatTime12h(schedule.endTime)})
                </label>
                <input
                  id="sched-end"
                  type="time"
                  className="input tabular"
                  value={schedule.endTime}
                  onChange={(e) =>
                    onChange({ ...settings, schedule: { ...schedule, endTime: e.target.value } })
                  }
                />
              </div>
            </div>

            <div>
              <div className="field-label">24-hour window preview</div>
              <div className="timeline-bar" aria-hidden="true">
                {startPct === endPct ? (
                  <div className="timeline-segment" style={{ left: '0%', width: '100%' }} />
                ) : startPct < endPct ? (
                  <div
                    className="timeline-segment"
                    style={{ left: `${startPct}%`, width: `${endPct - startPct}%` }}
                  />
                ) : (
                  <>
                    <div
                      className="timeline-segment"
                      style={{ left: `${startPct}%`, width: `${100 - startPct}%` }}
                    />
                    <div
                      className="timeline-segment"
                      style={{ left: '0%', width: `${endPct}%` }}
                    />
                  </>
                )}
                <div className="timeline-now" style={{ left: `${nowPct}%` }} title="Current time" />
              </div>
              <div className="timeline-labels">
                <span>12 AM</span>
                <span>6 AM</span>
                <span>12 PM</span>
                <span>6 PM</span>
                <span>12 AM</span>
              </div>
            </div>
          </div>
        )}

        <div className="field-grid" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
          <div className="field">
            <label className="field-label" htmlFor="daily-cap">
              Overall daily cap (optional)
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                id="daily-cap"
                type="number"
                min={0}
                step={0.5}
                className="input tabular"
                style={{ maxWidth: 140 }}
                placeholder="No cap"
                value={schedule.dailyGlobalLimitHours ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  onChange({
                    ...settings,
                    schedule: {
                      ...schedule,
                      dailyGlobalLimitHours: raw === '' ? null : Math.max(0.5, Number(raw)),
                    },
                  });
                }}
              />
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                hours combined per day
              </span>
            </div>
          </div>
          <div className="field" style={{ justifyContent: 'center' }}>
            <RuleToggle
              checked={settings.stopAllOnAnyLimit}
              onChange={(stopAllOnAnyLimit) => onChange({ ...settings, stopAllOnAnyLimit })}
              label="Stop all games if any game hits its limit"
              description="Off by default — only the game that hits its limit stops while the rest continue."
            />
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Trading & gifts</h2>
            <p className="panel-desc">
              Control how Steam gift offers, donations, and trading card swaps are handled.
            </p>
          </div>
        </div>
        <RuleToggle
          checked={trading.acceptGifts}
          onChange={(acceptGifts) => onChange({ ...settings, trading: { ...trading, acceptGifts } })}
          label="Automatically accept Steam gifts"
          description="Adds incoming game gifts to your library without waiting for manual confirmation."
        />
        <RuleToggle
          checked={trading.acceptDonations}
          onChange={(acceptDonations) =>
            onChange({ ...settings, trading: { ...trading, acceptDonations } })
          }
          label="Accept free trade donations"
          description="Accepts one-sided trade offers where someone gives you items and asks for nothing in return."
        />
        <RuleToggle
          checked={trading.steamTradeMatcher}
          onChange={(steamTradeMatcher) =>
            onChange({ ...settings, trading: { ...trading, steamTradeMatcher } })
          }
          label="Match duplicate trading cards (fair 1-for-1)"
          description="Allows swaps for duplicate cards from the same set so completing badges is easier."
        />
        <RuleToggle
          checked={trading.dontAcceptBotTrades}
          onChange={(dontAcceptBotTrades) =>
            onChange({ ...settings, trading: { ...trading, dontAcceptBotTrades } })
          }
          label="Ignore automatic trades from other bots"
          description="Recommended if you prefer not to trade with automated bot accounts."
        />
        <RuleToggle
          checked={trading.rejectInvalidTrades}
          onChange={(rejectInvalidTrades) =>
            onChange({ ...settings, trading: { ...trading, rejectInvalidTrades } })
          }
          label="Automatically decline invalid trade offers"
          description="Declines lopsided or unsupported offers right away to keep your trade list tidy."
        />
        <RuleToggle
          checked={trading.rejectInvalidFriendInvites}
          onChange={(rejectInvalidFriendInvites) =>
            onChange({ ...settings, trading: { ...trading, rejectInvalidFriendInvites } })
          }
          label="Automatically decline unknown friend requests"
          description="Keeps spam invites out while keeping your existing friends list untouched."
        />
        <RuleToggle
          checked={trading.rejectInvalidGroupInvites}
          onChange={(rejectInvalidGroupInvites) =>
            onChange({ ...settings, trading: { ...trading, rejectInvalidGroupInvites } })
          }
          label="Automatically decline Steam group invites"
          description="Ignores unsolicited group invites automatically."
        />
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Safety rules (optional)</h2>
            <p className="panel-desc">
              Helpful safeguards you can turn on or off anytime.
            </p>
          </div>
        </div>
        <RuleToggle
          checked={safety.skipRefundableGames}
          onChange={(skipRefundableGames) =>
            onChange({ ...settings, safety: { ...safety, skipRefundableGames } })
          }
          label="Skip newly bought games you might refund"
          description="Avoids running games with under 2 hours played so you stay eligible for Steam refunds."
        />
        <RuleToggle
          checked={safety.skipUnplayedGames}
          onChange={(skipUnplayedGames) =>
            onChange({ ...settings, safety: { ...safety, skipUnplayedGames } })
          }
          label="Skip games you have never launched"
          description="Leaves brand-new untouched games alone until you play them once yourself."
        />
        <RuleToggle
          checked={safety.offlineFarming}
          onChange={(offlineFarming) =>
            onChange({ ...settings, safety: { ...safety, offlineFarming } })
          }
          label="Appear offline while running"
          description="Hides the green 'In-Game' status from your Steam friends while games run."
        />
        <RuleToggle
          checked={safety.autoUnpackBoosterPacks}
          onChange={(autoUnpackBoosterPacks) =>
            onChange({ ...settings, safety: { ...safety, autoUnpackBoosterPacks } })
          }
          label="Automatically unpack booster packs"
          description="Opens card booster packs as soon as they appear in your inventory."
        />
        <RuleToggle
          checked={safety.farmingPausedByDefault}
          onChange={(farmingPausedByDefault) =>
            onChange({ ...settings, safety: { ...safety, farmingPausedByDefault } })
          }
          label="Start paused when ArchiSteamFarm launches"
          description="Wait for you to press Start / Resume before beginning card drops."
        />
        <RuleToggle
          checked={safety.shutdownOnFarmingFinished}
          onChange={(shutdownOnFarmingFinished) =>
            onChange({ ...settings, safety: { ...safety, shutdownOnFarmingFinished } })
          }
          label="Shut down engine when all cards are done"
          description="Closes ArchiSteamFarm automatically once zero trading cards remain."
        />
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">When something goes wrong & pop-up alerts</h2>
            <p className="panel-desc">
              Decide how Time Turner recovers from problems and notifies you near your Windows clock.
            </p>
          </div>
        </div>
        <RuleToggle
          checked={errors.autoRestartOnCrash}
          onChange={(autoRestartOnCrash) =>
            onChange({ ...settings, errors: { ...errors, autoRestartOnCrash } })
          }
          label="Automatically restart after an unexpected stop"
          description="Lets ArchiSteamFarm recover cleanly if Steam disconnects or an update restarts it."
        />
        <RuleToggle
          checked={errors.notifyOnLimitHit}
          onChange={(notifyOnLimitHit) =>
            onChange({ ...settings, errors: { ...errors, notifyOnLimitHit } })
          }
          label="Pop-up notification when a game hits its hour limit"
          description="Shows a quick Windows toast when a target is reached and that game stops."
        />
        <RuleToggle
          checked={errors.notifyOnSteamGuard}
          onChange={(notifyOnSteamGuard) =>
            onChange({ ...settings, errors: { ...errors, notifyOnSteamGuard } })
          }
          label="Pop-up notification when Steam Guard is needed"
          description="Lets you know immediately when your phone approval or code is required."
        />
        <RuleToggle
          checked={errors.notifyOnScheduleChange}
          onChange={(notifyOnScheduleChange) =>
            onChange({ ...settings, errors: { ...errors, notifyOnScheduleChange } })
          }
          label="Pop-up notification when schedule pauses or resumes"
          description="Confirms when quiet hours start or end."
        />
        <RuleToggle
          checked={errors.notifyOnError}
          onChange={(notifyOnError) =>
            onChange({ ...settings, errors: { ...errors, notifyOnError } })
          }
          label="Pop-up notification on errors"
          description="Alerts you if ArchiSteamFarm cannot connect or loses your Steam session."
        />
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Action limits (gentle pacing)</h2>
            <p className="panel-desc">
              Spaces out Steam requests so your account is less likely to hit temporary cooldowns.
            </p>
          </div>
        </div>

        <div className="field-grid">
          <div className="field">
            <label className="field-label" htmlFor="lim-login">
              Pause between login attempts
            </label>
            <div className="slider-row">
              <input
                id="lim-login"
                type="range"
                min={5}
                max={60}
                value={limits.loginLimiterSeconds}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    limits: { ...limits, loginLimiterSeconds: Number(e.target.value) },
                  })
                }
              />
              <span className="slider-val">{limits.loginLimiterSeconds} sec</span>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="lim-web">
              Pause between Steam store checks
            </label>
            <div className="slider-row">
              <input
                id="lim-web"
                type="range"
                min={100}
                max={2000}
                step={50}
                value={limits.webLimiterMs}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    limits: { ...limits, webLimiterMs: Number(e.target.value) },
                  })
                }
              />
              <span className="slider-val">{limits.webLimiterMs} ms</span>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="lim-farm">
              Check card drops every
            </label>
            <div className="slider-row">
              <input
                id="lim-farm"
                type="range"
                min={5}
                max={60}
                value={limits.farmingDelayMinutes}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    limits: { ...limits, farmingDelayMinutes: Number(e.target.value) },
                  })
                }
              />
              <span className="slider-val">{limits.farmingDelayMinutes} min</span>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="lim-max">
              Max single card-farming run before rotating
            </label>
            <div className="slider-row">
              <input
                id="lim-max"
                type="range"
                min={1}
                max={24}
                value={limits.maxFarmingHoursPerRun}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    limits: { ...limits, maxFarmingHoursPerRun: Number(e.target.value) },
                  })
                }
              />
              <span className="slider-val">{limits.maxFarmingHoursPerRun} hrs</span>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="lim-trade">
              Check trade offers every
            </label>
            <div className="slider-row">
              <input
                id="lim-trade"
                type="range"
                min={0}
                max={180}
                step={15}
                value={limits.tradeCheckMinutes}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    limits: { ...limits, tradeCheckMinutes: Number(e.target.value) },
                  })
                }
              />
              <span className="slider-val">
                {limits.tradeCheckMinutes === 0 ? 'Off' : `${limits.tradeCheckMinutes} min`}
              </span>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="lim-gift">
              Pause between gift checks
            </label>
            <div className="slider-row">
              <input
                id="lim-gift"
                type="range"
                min={1}
                max={15}
                value={limits.giftsLimiterSeconds}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    limits: { ...limits, giftsLimiterSeconds: Number(e.target.value) },
                  })
                }
              />
              <span className="slider-val">{limits.giftsLimiterSeconds} sec</span>
            </div>
          </div>
        </div>
      </section>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button type="button" className="btn btn-primary" onClick={onSaveAndApply}>
          Save rules & generate settings files
        </button>
      </div>
    </div>
  );
}
