const LATEST_RELEASE = 'https://api.github.com/repos/jmguardianx-dev/Time-Turner/releases/latest';

export interface UpdateInfo {
  version: string;
  url: string;
  newer: boolean;
}

/** Compares versions number by number, so 2.10.0 counts as newer than 2.9.0. */
export function isNewer(candidate: string, current: string): boolean {
  const parts = (v: string) => v.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const a = parts(candidate);
  const b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

export async function checkForUpdate(current: string): Promise<UpdateInfo> {
  const res = await fetch(LATEST_RELEASE, {
    headers: { Accept: 'application/vnd.github+json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`GitHub answered with ${res.status}.`);
  const release: { tag_name: string } = await res.json();
  const version = release.tag_name.replace(/^v/i, '');
  return {
    version,
    url: `https://github.com/jmguardianx-dev/Time-Turner/releases/tag/${encodeURIComponent(release.tag_name)}`,
    newer: isNewer(version, current),
  };
}
