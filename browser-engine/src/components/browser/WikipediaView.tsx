import { type FormEvent, useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, BookOpen, ExternalLink, Loader2, LogIn, Search } from 'lucide-react';
import type { IBrowserEngine } from '../../types/contracts';
import { fetchWithTimeout, openDockedWindow } from './siteRouting';

interface WikipediaViewProps {
  url: string;
  onAction: (fn: () => void) => void;
  engine: IBrowserEngine;
}

interface WikiState {
  url: string;
  title: string;
  extract: string;
  thumbnailUrl: string | null;
  links: string[];
  error: string | null;
}

const FEATURED = [
  { title: 'Doubly linked list', slug: 'Doubly_linked_list', desc: 'Nodes with prev & next pointers' },
  { title: 'Linked list', slug: 'Linked_list', desc: 'Linear pointer-based data structure' },
  { title: 'Web browser', slug: 'Web_browser', desc: 'Navigation history & tab architecture' },
  { title: 'World Wide Web', slug: 'World_Wide_Web', desc: 'Hypertext & HTTP fundamentals' },
];

function parseWikiUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (host.startsWith('auth.')) return { lang: 'en', title: null, isLogin: true };
    const [sub] = host.split('.');
    const lang = host.split('.').length >= 3 && sub !== 'www' && sub !== 'm' ? sub : 'en';
    const qTitle = parsed.searchParams.get('title') ?? '';
    const isLogin = [parsed.pathname, qTitle].some((s) => s.includes('Special:UserLogin') || s.includes('Special:CreateAccount'));
    if (isLogin) return { lang, title: null, isLogin: true };
    const rawSlug = parsed.pathname.startsWith('/wiki/') ? decodeURIComponent(parsed.pathname.slice(6)) : qTitle;
    return { lang, title: !rawSlug || rawSlug === 'Main_Page' ? null : rawSlug.replace(/_/g, ' '), isLogin: false };
  } catch {
    return { lang: 'en', title: null, isLogin: false };
  }
}

export function WikipediaView({ url, onAction, engine }: WikipediaViewProps) {
  const { lang, title, isLogin } = parseWikiUrl(url);
  const [searchDraft, setSearchDraft] = useState('');
  const [state, setState] = useState<WikiState>({ url: '', title: '', extract: '', thumbnailUrl: null, links: [], error: null });

  useEffect(() => {
    if (!title || isLogin) return;
    const controller = new AbortController();
    const api =
      `https://${lang}.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}` +
      '&prop=extracts|pageimages|links&explaintext=1&exchars=3200&pithumbsize=280&pllimit=12&plnamespace=0&redirects=1&format=json&origin=*';

    fetchWithTimeout(api, controller.signal)
      .then((res) => {
        if (!res.ok) throw new Error(`Wikipedia API returned HTTP ${res.status}.`);
        return res.json() as Promise<{ query?: { pages?: Record<string, { missing?: string; title?: string; extract?: string; thumbnail?: { source?: string }; links?: Array<{ title?: string }> }> } }>;
      })
      .then((data) => {
        const page = data.query?.pages ? Object.values(data.query.pages)[0] : undefined;
        if (!page || page.missing !== undefined) {
          setState({ url, title, extract: '', thumbnailUrl: null, links: [], error: `Article "${title}" was not found on ${lang}.wikipedia.org.` });
          return;
        }
        setState({
          url,
          title: page.title ?? title,
          extract: page.extract?.trim() || 'No summary text available for this article.',
          thumbnailUrl: page.thumbnail?.source ?? null,
          links: (page.links ?? []).map((l) => l.title ?? '').filter((t) => t && !t.includes(':')).slice(0, 10),
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setState({ url, title, extract: '', thumbnailUrl: null, links: [], error: err instanceof Error ? err.message : 'Unable to reach Wikipedia.' });
        }
      });

    return () => controller.abort();
  }, [isLogin, lang, title, url]);

  const loginUrl = `https://${lang}.wikipedia.org/wiki/Special:UserLogin`;
  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchDraft.trim();
    if (!q) return;
    onAction(() => engine.visit(`https://search.live/?q=${encodeURIComponent(q)}`, `Search: ${q}`));
    setSearchDraft('');
  };

  const header = (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
      <div className="flex items-center gap-2">
        <BookOpen className="h-4 w-4 shrink-0 text-cyan-400" />
        <span className="font-mono text-xs font-bold text-slate-100">{lang}.wikipedia.org</span>
      </div>
      <form onSubmit={handleSearch} className="flex min-w-[200px] flex-1 items-center gap-2">
        <input
          type="text"
          aria-label="Search Wikipedia"
          value={searchDraft}
          onChange={(e) => setSearchDraft(e.target.value)}
          placeholder="Search Wikipedia topics..."
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-700/80 bg-slate-950 px-3 font-mono text-xs text-cyan-100 placeholder-slate-500 outline-none focus:border-cyan-400"
        />
        <button type="submit" className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-cyan-500/40 bg-cyan-500/20 px-3 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/30">
          <Search className="h-3.5 w-3.5 shrink-0" />
          Search
        </button>
      </form>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" onClick={() => openDockedWindow(loginUrl)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-violet-500/40 bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/30">
          <LogIn className="h-3.5 w-3.5 shrink-0" />
          Log in ↗
        </button>
        <button type="button" onClick={() => openDockedWindow(url)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200">
          Full Page
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );

  if (isLogin) {
    return (
      <div className="min-h-[520px] rounded-b-xl bg-slate-950/90 p-5 text-slate-200">
        {header}
        <div className="rounded-xl border border-violet-500/40 bg-violet-950/25 p-5">
          <h3 className="text-base font-bold text-slate-100">Wikipedia Sign-In Window</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Wikipedia login pages (<span className="font-mono text-cyan-300">auth.wikimedia.org</span>) open in a dedicated browser window so you can sign in without iframe restrictions.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => openDockedWindow(loginUrl)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-violet-500/50 bg-violet-500/25 px-4 py-2 text-xs font-semibold text-violet-100 transition hover:bg-violet-500/35">
              <LogIn className="h-3.5 w-3.5 shrink-0" />
              Open Wikipedia Login Window ↗
            </button>
            <button type="button" onClick={() => onAction(() => engine.visit(`https://${lang}.wikipedia.org`, 'Wikipedia'))} className="whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200">
              Back to Wikipedia Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!title) {
    return (
      <div className="min-h-[520px] rounded-b-xl bg-slate-950/90 p-5 text-slate-200">
        {header}
        <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-cyan-400/90">Featured Articles (Click to Read &amp; Log in History)</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FEATURED.map((item) => (
            <button key={item.slug} type="button" onClick={() => onAction(() => engine.visit(`https://${lang}.wikipedia.org/wiki/${item.slug}`, item.title))} className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 text-left transition hover:border-cyan-400/50 hover:bg-slate-800/80">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-cyan-300">{item.title}</div>
                <div className="mt-1 text-xs text-slate-400">{item.desc}</div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-cyan-400/70" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  const isLoading = state.url !== url;
  return (
    <div className="min-h-[520px] rounded-b-xl bg-slate-950/90 p-5 text-slate-200">
      {header}
      {isLoading && (
        <div className="flex items-center justify-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/75 py-14 text-xs font-medium text-cyan-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading &ldquo;{title}&rdquo; from Wikipedia...</span>
        </div>
      )}
      {!isLoading && state.error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-4 text-xs text-rose-200">
          <div className="flex items-center gap-2 font-semibold text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Could not load article in Reader</span>
          </div>
          <p className="mt-1.5 text-rose-200/85">{state.error}</p>
          <button type="button" onClick={() => openDockedWindow(url)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-200">
            Open in Floating Window ↗
          </button>
        </div>
      )}
      {!isLoading && !state.error && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/85 p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold text-slate-100">{state.title}</h3>
                <div className="mt-2 max-h-[260px] overflow-y-auto pr-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-300">{state.extract}</div>
              </div>
              {state.thumbnailUrl && <img src={state.thumbnailUrl} alt={state.title} className="h-36 w-full shrink-0 rounded-lg border border-slate-800 object-cover sm:w-40" />}
            </div>
          </div>
          {state.links.length > 0 && (
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-cyan-400/90">Linked Articles (Click to Navigate &amp; Log)</div>
              <div className="flex flex-wrap gap-2">
                {state.links.map((l) => (
                  <button key={l} type="button" onClick={() => onAction(() => engine.visit(`https://${lang}.wikipedia.org/wiki/${encodeURIComponent(l.replace(/ /g, '_'))}`, l))} className="whitespace-nowrap rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:border-cyan-400/50 hover:bg-slate-800">
                    {l}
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
