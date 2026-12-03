const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function getHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function isPrivateOrLocalUrl(rawUrl: string): boolean {
  const host = getHostname(rawUrl);
  if (!host || host === 'localhost' || host === '::1' || host === '[::1]' || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function isWikipediaOrWikimediaUrl(rawUrl: string): boolean {
  const host = getHostname(rawUrl);
  return host === 'wikipedia.org' || host.endsWith('.wikipedia.org') || host === 'wikimedia.org' || host.endsWith('.wikimedia.org');
}

export function isYouTubeUrl(rawUrl: string): boolean {
  const host = getHostname(rawUrl).replace(/^(www\.|m\.)/, '');
  return host === 'youtube.com' || host === 'youtu.be' || host === 'music.youtube.com';
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_ID_PATTERN.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'music.youtube.com') {
      const watchId = parsed.searchParams.get('v') ?? '';
      if (YOUTUBE_ID_PATTERN.test(watchId)) return watchId;
      const [kind, id = ''] = parsed.pathname.split('/').filter(Boolean);
      if ((kind === 'shorts' || kind === 'embed' || kind === 'live') && YOUTUBE_ID_PATTERN.test(id)) return id;
    }
  } catch {
    return null;
  }
  return null;
}

export function openDockedWindow(url: string): void {
  const popup = window.open(
    url,
    'browserEngineLiveWindow',
    'width=1024,height=720,left=120,top=90,menubar=no,toolbar=yes,location=yes,resizable=yes,scrollbars=yes',
  );
  popup?.focus();
}

/** Runs fetch with an automatic timeout linked cleanly to an optional external AbortSignal. */
export async function fetchWithTimeout(url: string, signal: AbortSignal, timeoutMs = 8500): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  signal.addEventListener('abort', onAbort);
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, { signal: controller.signal });
  } catch (err) {
    if (timedOut) throw new Error('Request timed out waiting for the site to respond.');
    throw err;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}
