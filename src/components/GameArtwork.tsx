import { useState, useEffect } from 'react';

interface GameArtworkProps {
  appId: number;
  name: string;
  src?: string;
  /** Used when src cannot be loaded */
  fallbackSrc?: string;
  className?: string;
  compact?: boolean;
}

function getInitials(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'TT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function GameArtwork({ appId, name, src, fallbackSrc, className = '', compact = false }: GameArtworkProps) {
  const candidates = [
    src,
    fallbackSrc,
    `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`,
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/capsule_616x353.jpg`,
  ].filter((v, i, arr): v is string => Boolean(v) && arr.indexOf(v) === i);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [appId, src]);

  const currentUrl = candidates[attempt];

  if (!currentUrl) {
    return (
      <div className={`game-art-fallback ${className}`} aria-label={name}>
        <span className="game-art-initials" style={compact ? { fontSize: 13 } : undefined}>
          {getInitials(name)}
        </span>
        {!compact && <span className="game-art-caption">{name}</span>}
      </div>
    );
  }

  return (
    <img
      src={currentUrl}
      alt={name}
      loading="lazy"
      decoding="async"
      className={`game-art-img ${className}`}
      onError={() => setAttempt((prev) => prev + 1)}
    />
  );
}
