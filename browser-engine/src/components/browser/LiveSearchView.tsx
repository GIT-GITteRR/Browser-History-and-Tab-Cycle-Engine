import { useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink, Globe, Loader2, Search } from 'lucide-react';
import type { IBrowserEngine } from '../../types/contracts';
import { fetchWithTimeout } from './siteRouting';

interface Props {
  url: string;
  onAction: (fn: () => void) => void;
  engine: IBrowserEngine;
}

type Provider = 'wiki' | 'ddg';
interface SearchItem {
  key: string;
  title: string;
  url: string;
  snippet: string;
  displayHost: string;
}

const HTML_ENTITIES: Record<string, string> = {
  '&quot;': '"',
  '&#039;': "'",
  '&#39;': "'",
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&nbsp;': ' ',
};

function parseSearchParams(rawUrl: string): { query: string; provider: Provider } {
  try {
    const parsed = new URL(rawUrl);
    return {
      query: (parsed.searchParams.get('q') ?? '').trim(),
      provider: parsed.searchParams.get('engine') === 'ddg' ? 'ddg' : 'wiki',
    };
  } catch {
    return { query: '', provider: 'wiki' };
  }
}

const stripHtml = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:quot|#0?39|amp|lt|gt|nbsp);/g, (m) => HTML_ENTITIES[m] ?? m)
    .trim();

const cleanDdg = (text: string) =>
  text.replace(/\*{4}/g, ' ').replace(/\*{2}/g, '').replace(/\s+/g, ' ').trim();

function unwrapDdgHref(rawHref: string): string | null {
  try {
    const u = new URL(rawHref);
    if (u.hostname.endsWith('duckduckgo.com') && u.pathname === '/l/') {
      const target = u.searchParams.get('uddg');
      if (!target) return null;
      const decoded = new URL(target);
      return decoded.protocol === 'http:' || decoded.protocol === 'https:' ? decoded.href : null;
    }
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

function parseDdgLite(markdown: string): SearchItem[] {
  const lines = markdown.split(/\r?\n/);
  const items: SearchItem[] = [];
  const headerRe = /^(\d+)\.\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/;

  for (let i = 0; i < lines.length && items.length < 10; ) {
    const match = headerRe.exec(lines[i].trim());
    if (!match) {
      i += 1;
      continue;
    }
    const title = cleanDdg(match[2]);
    const dest = unwrapDdgHref(match[3]);
    i += 1;

    const body: string[] = [];
    while (i < lines.length && lines[i].trim() && !headerRe.test(lines[i].trim())) {
      body.push(lines[i].trim());
      i += 1;
    }
    if (!dest) continue;

    let displayHost = '';
    try {
      displayHost = new URL(dest).hostname;
    } catch {
      displayHost = '';
    }
    const last = body[body.length - 1] ?? '';
    if (last && !last.includes(' ') && last.includes('.')) body.pop();

    items.push({
      key: `${items.length}-${dest}`,
      title,
      url: dest,
      snippet: cleanDdg(body.join(' ')),
      displayHost,
    });
  }
  return items;
}

export function LiveSearchView({ url, onAction, engine }: Props) {
  const { query, provider } = parseSearchParams(url);
  const fetchKey = query ? `${provider}::${query}` : '';
  const [state, setState] = useState<{ fetchKey: string; results: SearchItem[]; error: string | null }>({
    fetchKey: '',
    results: [],
    error: null,
  });

  useEffect(() => {
    if (!query || !fetchKey) return;
    const controller = new AbortController();
    const targetUrl =
      provider === 'wiki'
        ? `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`
        : `https://r.jina.ai/https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`;

    fetchWithTimeout(targetUrl, controller.signal, 9000)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(
            `${provider === 'wiki' ? 'Wikipedia search failed' : 'DuckDuckGo Lite returned'} HTTP ${res.status}.`,
          );
        }
        if (provider === 'wiki') {
          const data = (await res.json()) as {
            query?: { search?: Array<{ pageid: number; title: string; snippet: string }> };
          };
          const raw = Array.isArray(data.query?.search) ? data.query.search.slice(0, 8) : [];
          return raw.map((item) => ({
            key: String(item.pageid),
            title: item.title,
            url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
            snippet: stripHtml(item.snippet),
            displayHost: 'en.wikipedia.org',
          }));
        }
        return parseDdgLite(await res.text());
      })
      .then((results) => setState({ fetchKey, results, error: null }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          fetchKey,
          results: [],
          error: err instanceof Error ? err.message : 'Unable to reach live search service.',
        });
      });

    return () => controller.abort();
  }, [fetchKey, provider, query]);

  const isLoading = Boolean(fetchKey) && state.fetchKey !== fetchKey;
  const error = state.fetchKey === fetchKey ? state.error : null;
  const results = state.fetchKey === fetchKey ? state.results : [];
  const externalUrl =
    provider === 'ddg'
      ? `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`
      : `https://www.google.com/search?q=${encodeURIComponent(query)}`;

  const switchProvider = (next: Provider) => {
    if (!query) return;
    const nextUrl =
      next === 'ddg'
        ? `https://search.live/?engine=ddg&q=${encodeURIComponent(query)}`
        : `https://search.live/?q=${encodeURIComponent(query)}`;
    onAction(() => engine.visit(nextUrl, next === 'ddg' ? `DDG: ${query}` : `Search: ${query}`));
  };

  return (
    <div className="min-h-[520px] rounded-b-xl bg-slate-950/85 p-5 text-slate-200">
      <div className="mb-4 space-y-3 rounded-lg border border-cyan-500/30 bg-cyan-950/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {provider === 'ddg' ? (
              <Globe className="h-5 w-5 shrink-0 text-amber-400" />
            ) : (
              <Search className="h-5 w-5 shrink-0 text-cyan-400" />
            )}
            <div className="min-w-0">
              <div className="font-mono text-[11px] uppercase tracking-wider text-cyan-400/90">
                {provider === 'ddg' ? 'DuckDuckGo Lite Web Search' : 'Live Wikipedia Search'}
              </div>
              <h3 className="truncate text-base font-bold text-slate-100">
                {query ? `Results for "${query}"` : 'Enter a search query'}
              </h3>
            </div>
          </div>

          {query && (
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
            >
              {provider === 'ddg' ? 'Open DuckDuckGo (New Tab)' : 'Search on Google (New Tab)'}
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          )}
        </div>

        {query && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Backend:
            </span>
            {(['wiki', 'ddg'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => switchProvider(p)}
                className={`whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                  provider === p
                    ? p === 'wiki'
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                      : 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                {p === 'wiki' ? 'Wikipedia' : 'DuckDuckGo Lite'}
              </button>
            ))}
          </div>
        )}
      </div>

      {!query && (
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 text-xs text-slate-400">
          Type any topic in the address bar above (for example,{' '}
          <code className="font-mono text-cyan-300">linked list</code>) to search live results.
        </div>
      )}

      {isLoading && (
        <div className="flex items-center justify-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900/70 py-12 text-xs font-medium text-cyan-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>
            Querying {provider === 'ddg' ? 'DuckDuckGo Lite' : 'Wikipedia'} for &ldquo;{query}&rdquo;...
          </span>
        </div>
      )}

      {!isLoading && error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 p-4 text-xs text-rose-200">
          <div className="flex items-center gap-2 font-semibold text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Live search is currently unavailable</span>
          </div>
          <p className="mt-1.5 text-rose-200/80">
            {error} Try switching backends above or visit{' '}
            <button
              type="button"
              onClick={() => onAction(() => engine.visit('https://home.local', 'Home'))}
              className="whitespace-nowrap font-mono underline hover:text-cyan-300"
            >
              home.local
            </button>
            .
          </p>
        </div>
      )}

      {!isLoading && !error && query && results.length === 0 && (
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 text-xs text-slate-400">
          No results matched <span className="font-mono text-slate-200">{query}</span>. Try switching search backend or opening the external search link above.
        </div>
      )}

      {!isLoading && !error && results.length > 0 && (
        <div className="space-y-3">
          {results.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onAction(() => engine.visit(item.url, item.title))}
              className="block w-full rounded-lg border border-slate-800 bg-slate-900/85 p-3.5 text-left transition hover:border-cyan-400/50 hover:bg-slate-800/80"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-cyan-300">{item.title}</span>
                <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-slate-400">
                  {item.displayHost} →
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {item.snippet || 'Open page inside the browser simulator.'}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
