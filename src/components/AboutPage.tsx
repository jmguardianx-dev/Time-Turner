import { ExternalLink, Heart, Shield, Code2, Layers } from 'lucide-react';
import { openExternalLink } from '../lib/bridge';
import { UpdateCheck } from './UpdateCheck';
import { version } from '../../package.json';
import logoUrl from '../assets/logo.png';

export function AboutPage() {
  const credits = [
    {
      name: 'ArchiSteamFarm',
      author: 'JustArchiNET',
      license: 'Apache 2.0',
      desc: 'Signs in to Steam and runs the games you chose. Time Turner controls it.',
      url: 'https://github.com/JustArchiNET/ArchiSteamFarm',
    },
    {
      name: 'SteamKit2',
      author: 'SteamRE',
      license: 'LGPL 2.1',
      desc: 'Lets ArchiSteamFarm talk to Steam without the Steam app being open.',
      url: 'https://github.com/SteamRE/SteamKit',
    },
    {
      name: 'Tauri & Rust',
      author: 'Tauri Programme',
      license: 'MIT / Apache 2.0',
      desc: 'The Windows part of the app: the window, the icon next to the clock and the notifications.',
      url: 'https://tauri.app',
    },
    {
      name: 'React, TypeScript & Lucide',
      author: 'their open-source contributors',
      license: 'MIT',
      desc: 'Everything you see on screen, including the icons.',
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
              A Windows app that runs ArchiSteamFarm for you. Pick games by name, see how long each has run, and set a limit for when it should stop.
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
            <UpdateCheck current={version} />
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Made by</h2>
            <p className="panel-desc">
              Who made it, and where your data goes.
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
              Made by <strong>jmguardianx-dev</strong>, who wanted to use ArchiSteamFarm without its text window and JSON files.
            </p>
          </div>
          <div className="credit-item">
            <div className="credit-item-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Shield size={15} style={{ color: 'var(--accent)' }} />
                Your data
              </span>
            </div>
            <p className="credit-item-desc">
              Your settings, login and hours are saved on this PC. Sign-in goes to Steam, and game names and pictures come from the Steam store.
            </p>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Open-source projects used</h2>
            <p className="panel-desc">
              Time Turner wouldn't work without these.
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
            <strong style={{ color: 'var(--text-primary)' }}>Notices:</strong> Steam and the game artwork belong to Valve and the game publishers. Time Turner has no connection to Valve, JustArchiNET or Warner Bros. Licensed under the Apache License 2.0.
          </div>
        </div>
      </section>
    </div>
  );
}
