import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  ExternalLink,
  Globe,
  Home,
  Loader2,
  Newspaper,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import type { EngineSnapshot, IBrowserEngine } from '../../types/contracts';
import { LiveSearchView } from './LiveSearchView';
import {
  fetchWithTimeout,
  getHostname,
  isPrivateOrLocalUrl,
  isWikipediaOrWikimediaUrl,
  isYouTubeUrl,
  openDockedWindow,
} from './siteRouting';
import { WikipediaView } from './WikipediaView';
import { YouTubeView } from './YouTubeView';

interface Props {
  snapshot: EngineSnapshot;
  onAction: (fn: () => void) => void;
  engine: IBrowserEngine;
}

interface PageLink {
  label: string;
  url: string;
  title: string;
  description: string;
}

interface BuiltInPage {
  title: string;
  subtitle: string;
  accentClass: string;
  links: PageLink[];
}

const BUILT_IN_PAGES: Record<string, BuiltInPage> = {
  'https://home.local': {
    title: 'Browser Start Page',
    subtitle: 'Jump to simulated sites, live Wikipedia articles, or embedded YouTube videos.',
    accentClass: 'bg-cyan-950/40 border-cyan-500/40 text-cyan-200',
    links: [
      { label: 'Developer Docs', url: 'https://docs.dev', title: 'Docs', description: 'Guides & pointer diagrams' },
      { label: 'Wikipedia (Live)', url: 'https://en.wikipedia.org', title: 'Wikipedia', description: 'Live encyclopedia & search' },
      { label: 'YouTube Player Console', url: 'https://www.youtube.com', title: 'YouTube', description: 'Play embedded YouTube videos' },
      { label: 'Search "Linked list"', url: 'https://search.live/?q=linked%20list', title: 'Search: linked list', description: 'Live Wikipedia search demo' },
    ],
  },
  'https://docs.dev': {
    title: 'Developer Documentation',
    subtitle: 'Reference notes on doubly-linked browsing history and invariant checking.',
    accentClass: 'bg-indigo-950/40 border-indigo-500/40 text-indigo-200',
    links: [
      { label: 'Daily News', url: 'https://news.app', title: 'News', description: 'Read tech stories' },
      { label: 'Web Search', url: 'https://search.io', title: 'Search', description: 'Look up topics' },
      { label: 'Demo Shop', url: 'https://shop.demo', title: 'Shop', description: 'Browse demo catalog' },
      { label: 'Back to Home', url: 'https://home.local', title: 'Home', description: 'Return to start page' },
    ],
  },
  'https://news.app': {
    title: 'Daily Tech News',
    subtitle: 'Live demo articles demonstrating forward history truncation when branching.',
    accentClass: 'bg-amber-950/40 border-amber-500/40 text-amber-200',
    links: [
      { label: 'Read Docs', url: 'https://docs.dev', title: 'Docs', description: 'Open technical documentation' },
      { label: 'Visit Shop', url: 'https://shop.demo', title: 'Shop', description: 'Explore hardware deals' },
      { label: 'Search Archive', url: 'https://search.io', title: 'Search', description: 'Query news archive' },
      { label: 'Start Page', url: 'https://home.local', title: 'Home', description: 'Go to home.local' },
    ],
  },
  'https://shop.demo': {
    title: 'Demo Storefront',
    subtitle: 'Simulated shopping page for multi-tab and back/forward navigation demos.',
    accentClass: 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200',
    links: [
      { label: 'Compare in Search', url: 'https://search.io', title: 'Search', description: 'Search product reviews' },
      { label: 'Product Docs', url: 'https://docs.dev', title: 'Docs', description: 'Check spec sheets' },
      { label: 'Tech News', url: 'https://news.app', title: 'News', description: 'Launch coverage' },
      { label: 'Home Portal', url: 'https://home.local', title: 'Home', description: 'Return to portal' },
    ],
  },
  'https://search.io': {
    title: 'Search Portal',
    subtitle: 'Pick a result below to append a new history node or prune forward history.',
    accentClass: 'bg-violet-950/40 border-violet-500/40 text-violet-200',
    links: [
      { label: 'Developer Docs', url: 'https://docs.dev', title: 'Docs', description: 'Official API guides' },
      { label: 'Daily News', url: 'https://news.app', title: 'News', description: 'Latest tech updates' },
      { label: 'Demo Shop', url: 'https://shop.demo', title: 'Shop', description: 'Featured products' },
      { label: 'Home Portal', url: 'https://home.local', title: 'Home', description: 'Start page' },
    ],
  },
};

const SITE_ICONS: Record<string, typeof Home> = {
  'https://home.local': Home,
  'https://docs.dev': BookOpen,
  'https://news.app': Newspaper,
  'https://shop.demo': ShoppingBag,
  'https://search.io': Search,
};

function extractReaderLinks(markdown: string): Array<{ label: string; url: string }> {
  const seen = new Set<string>();
  const links: Array<{ label: string; url: string }> = [];
  const regex = /\[([^\]\n]{2,60})\]\((https?:\/\/[^\s)]+)\)/g;

  for (let m = regex.exec(markdown); m && links.length < 8; m = regex.exec(markdown)) {
    const label = m[1].replace(/\s+/g, ' ').trim();
    const href = m[2].replace(/[.,;>]+$/, '').trim();
    try {
      const parsed = new URL(href);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        label &&
        !label.startsWith('Image') &&
        !label.includes('![') &&
        !seen.has(parsed.href) &&
        !/\.(png|jpg|svg)$/i.test(parsed.pathname)
      ) {
        seen.add(parsed.href);
        links.push({ label, url: parsed.href });
      }
    } catch {
      // Ignore malformed links.
    }
  }
  return links;
}

function toReadableText(rawText: string): string {
  const marker = 'Markdown Content:';
  const idx = rawText.search(/^Markdown Content:/m);
  const body = idx === -1 ? rawText : rawText.slice(idx + marker.length);
  return body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2')
    .replace(/^\s*(?:---|___|\*\*\*)\s*$/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function MockPage({ snapshot, onAction, engine }: Props) {
  const activeTab = snapshot.tabs.find((t) => t.id === snapshot.activeTabId) ?? snapshot.tabs[0];
  const currentUrl = activeTab ? activeTab.activeUrl : 'https://home.local';

  const [reloadNonce, setReloadNonce] = useState(0);
  const [readerState, setReaderState] = useState<{
    url: string;
    revision: number;
    content: string | null;
    links: Array<{ label: string; url: string }>;
    error: string | null;
  }>({ url: '', revision: -1, content: null, links: [], error: null });

  const isLiveSearch = currentUrl.startsWith('https://search.live/?') || currentUrl === 'https://search.live';
  const isWiki = isWikipediaOrWikimediaUrl(currentUrl);
  const isYouTube = isYouTubeUrl(currentUrl);
  const builtIn = BUILT_IN_PAGES[currentUrl];
  const isExternal = !isLiveSearch && !isWiki && !isYouTube && !builtIn;
  const isPrivate = isExternal && isPrivateOrLocalUrl(currentUrl);

  useEffect(() => {
    if (!isExternal || isPrivate) return;
    const controller = new AbortController();

    fetchWithTimeout(`https://r.jina.ai/${currentUrl}`, controller.signal, 8000)
      .then((res) => {
        if (!res.ok) throw new Error(`Site returned HTTP ${res.status} to Reader Mode.`);
        return res.text();
      })
      .then((text) => {
        const trimmed = text.trim();
        setReaderState({
          url: currentUrl,
          revision: reloadNonce,
          content: toReadableText(trimmed) || 'No readable text content found on this page.',
          links: extractReaderLinks(trimmed),
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setReaderState({
          url: currentUrl,
          revision: reloadNonce,
          content: null,
          links: [],
          error: err instanceof Error ? err.message : 'Unable to fetch readable page content.',
        });
      });

    return () => controller.abort();
  }, [currentUrl, isExternal, isPrivate, reloadNonce]);

  if (isLiveSearch) return <LiveSearchView url={currentUrl} onAction={onAction} engine={engine} />;
  if (isWiki) return <WikipediaView url={currentUrl} onAction={onAction} engine={engine} />;
  if (isYouTube) return <YouTubeView url={currentUrl} onAction={onAction} engine={engine} />;

  if (builtIn) {
    const Icon = SITE_ICONS[currentUrl] ?? Globe;
    return (
      <div className="min-h-[520px] rounded-b-xl bg-slate-950/80 p-5 text-slate-200">
        <div className={`mb-5 flex items-start gap-3.5 rounded-lg border p-4 ${builtIn.accentClass}`}>
          <div className="mt-0.5 shrink-0">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-mono text-xs font-semibold uppercase tracking-wide opacity-80">{currentUrl}</div>
            <h3 className="mt-0.5 text-lg font-bold text-slate-100">{builtIn.title}</h3>
            <p className="mt-1 text-sm text-slate-300">{builtIn.subtitle}</p>
          </div>
        </div>
        <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-cyan-400/90">
          Simulated Page Links (Click to Visit)
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {builtIn.links.map((link) => (
            <button
              key={link.url}
              type="button"
              onClick={() => onAction(() => engine.visit(link.url, link.title))}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-left transition hover:border-cyan-400/50 hover:bg-slate-800/80"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100">{link.label}</div>
                <div className="mt-0.5 text-xs text-slate-400">{link.description}</div>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-cyan-400/70" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  const host = getHostname(currentUrl) || currentUrl;
  const isLoading = readerState.url !== currentUrl || readerState.revision !== reloadNonce;

  return (
    <div className="min-h-[520px] rounded-b-xl bg-slate-950/90 p-5 text-slate-200">
      <div className="mb-4 rounded-xl border border-cyan-500/30 bg-slate-900/85 p-4 shadow-lg shadow-black/30">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5">
              <Globe className="h-4 w-4 shrink-0 text-cyan-400" />
              <span className="font-mono text-xs font-bold text-slate-100">{host}</span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-300">
              <ShieldCheck className="h-3 w-3 shrink-0" />
              LOGGED IN DLL
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${isLoading && !isPrivate ? 'animate-spin' : ''}`} />
              Reload Reader
            </button>
            <button
              type="button"
              onClick={() => openDockedWindow(currentUrl)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-500/50 bg-cyan-500/20 px-3.5 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/30"
            >
              Open Interactive Window
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </div>
        <div className="mt-2 truncate font-mono text-[11px] text-slate-400" title={currentUrl}>
          {currentUrl}
        </div>
      </div>

      {isPrivate && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-5 text-xs text-slate-200">
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Local or Private Network Site ({host})</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-slate-300">
            Private/local addresses are not forwarded to external Reader services. Use the window launcher below to open this local site directly.
          </p>
          <button
            type="button"
            onClick={() => openDockedWindow(currentUrl)}
            className="mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-500/50 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/30"
          >
            Launch {host} Window ↗
          </button>
        </div>
      )}

      {!isPrivate && isLoading && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-900/75 py-12 text-xs font-medium text-cyan-300">
          <div className="flex items-center gap-2.5">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading readable content for {host}...</span>
          </div>
          <button
            type="button"
            onClick={() => openDockedWindow(currentUrl)}
            className="whitespace-nowrap rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
          >
            Open {host} Window Now ↗
          </button>
        </div>
      )}

      {!isPrivate && !isLoading && readerState.error && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-5 text-xs text-slate-200">
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Interactive / Authenticated Site ({host})</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-slate-300">
            {readerState.error} Sites that require live sign-in or dynamic scripts open directly in a dedicated floating window so you can log in and browse without frame restrictions.
          </p>
          <button
            type="button"
            onClick={() => openDockedWindow(currentUrl)}
            className="mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-500/50 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/30"
          >
            Launch {host} Window ↗
          </button>
        </div>
      )}

      {!isPrivate && !isLoading && readerState.content && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/90">
            <div className="border-b border-slate-800 bg-slate-950/80 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-violet-300">
              Live Reader Mode • {host}
            </div>
            <pre className="max-h-[290px] overflow-y-auto whitespace-pre-wrap p-4 font-sans text-xs leading-relaxed text-slate-200">
              {readerState.content}
            </pre>
          </div>
          {readerState.links.length > 0 && (
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-cyan-400/90">
                Page Links (Click to Visit &amp; Log in History)
              </div>
              <div className="flex flex-wrap gap-2">
                {readerState.links.map((link) => (
                  <button
                    key={link.url}
                    type="button"
                    title={link.url}
                    onClick={() => onAction(() => engine.visit(link.url, link.label))}
                    className="inline-flex max-w-[230px] items-center gap-1 truncate whitespace-nowrap rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:border-cyan-400/50 hover:bg-slate-800"
                  >
                    <span className="truncate">{link.label}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 opacity-75" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
