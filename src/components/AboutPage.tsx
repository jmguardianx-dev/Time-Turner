import { ExternalLink, Heart, Shield, Code2, Layers } from 'lucide-react';
import { openExternalLink } from '../lib/bridge';
import { version } from '../../package.json';
import logoUrl from '../assets/logo.png';

export function AboutPage() {
  const credits = [
    {
      name: 'ArchiSteamFarm',
      author: 'JustArchiNET',
      license: 'Apache 2.0',
      desc: 'The trusted open-source engine running quietly behind Time Turner for Steam card farming, multi-game idling, and Steam Guard login.',
      url: 'https://github.com/JustArchiNET/ArchiSteamFarm',
    },
    {
      name: 'SteamKit2',
      author: 'SteamRE',
      license: 'LGPL 2.1',
      desc: 'Core Steam communication library that powers ArchiSteamFarm without needing the full Steam client open.',
      url: 'https://github.com/SteamRE/SteamKit',
    },
    {
      name: 'Tauri & Rust',
      author: 'Tauri Programme',
      license: 'MIT / Apache 2.0',
      desc: 'Provides the lightweight Windows desktop shell, hidden engine launcher, clock-area tray icon, and native pop-up notifications.',
      url: 'https://tauri.app',
    },
    {
      name: 'React, TypeScript & Lucide',
      author: 'Open Source Contributors',
      license: 'MIT',
      desc: 'Powers the Cinema Glass obsidian interface, switchable Simple / Technical views, crisp iconography, and QR code sign-in display.',
      url: 'https://lucide.dev',
    },
  ];

  return (
    <div className="page-wrap">
      <section className="panel">
        <div className="about-hero">
          <img
            src={logoUrl}
            alt="Time Turner hourglass logo"
            className="about-logo"
          />
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 style={{ margin: 0, fontSize: 22, fontFamily: 'var(--font-serif)', letterSpacing: '-0.02em' }}>
              Time Turner
            </h2>
            <p style={{ margin: '4px 0 10px', fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 620 }}>
              A calm, personal Windows desktop companion for ArchiSteamFarm — designed so anyone can understand what is running, search games with artwork, track and cap hours across multiple games, build settings files visually, and switch to raw technical details whenever needed.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="status-pill neutral tabular">Version {version}</span>
              <span className="status-pill ok">Developed by jmguardianx-dev</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => openExternalLink('https://github.com/jmguardianx-dev/Time-Turner')}
              >
                <ExternalLink size={13} />
                View on GitHub
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Creator & development</h2>
            <p className="panel-desc">
              Ownership and project attribution for Time Turner.
            </p>
          </div>
        </div>
        <div className="credit-grid">
          <div className="credit-item">
            <div className="credit-item-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Code2 size={15} style={{ color: 'var(--accent)' }} />
                Creator & developer
              </span>
            </div>
            <p className="credit-item-desc">
              Conceived, designed, and directed by <strong>jmguardianx-dev</strong> for personal Windows use — bringing plain-English controls, multi-game hour targets, visual config building, and Steam artwork to ArchiSteamFarm.
            </p>
          </div>
          <div className="credit-item">
            <div className="credit-item-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Shield size={15} style={{ color: 'var(--accent)' }} />
                Privacy & local storage
              </span>
            </div>
            <p className="credit-item-desc">
              Your Steam settings, login keys, rules, and logged hours stay locally on your own Windows PC. Nothing is uploaded to any external server by Time Turner.
            </p>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Attributions & open-source credits</h2>
            <p className="panel-desc">
              Time Turner is built with gratitude on top of the following projects.
            </p>
          </div>
        </div>
        <div className="credit-grid">
          {credits.map((c) => (
            <div key={c.name} className="credit-item">
              <div className="credit-item-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <Layers size={14} style={{ color: 'var(--accent)' }} />
                  {c.name}
                </span>
                <span className="status-pill neutral">{c.license}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>By {c.author}</div>
              <p className="credit-item-desc">{c.desc}</p>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ alignSelf: 'flex-start', paddingLeft: 0 }}
                onClick={() => openExternalLink(c.url)}
              >
                <ExternalLink size={12} />
                Open project page
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <Heart size={16} style={{ color: 'var(--accent)', marginTop: 2, flexShrink: 0 }} />
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <strong style={{ color: 'var(--text-primary)' }}>Notices:</strong> Steam, the Steam logo, and all game cover artwork belong to Valve Corporation and their respective game publishers. Time Turner is an independent personal desktop utility and is not affiliated with Valve, JustArchiNET, or Warner Bros. The name and hourglass emblem are inspired by classic time-keeping instruments. Licensed under the Apache License 2.0.
          </div>
        </div>
      </section>
    </div>
  );
}
