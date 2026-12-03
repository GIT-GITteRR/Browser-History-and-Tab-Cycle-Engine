import { type FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Undo2,
  X,
} from 'lucide-react';
import type { EngineSnapshot, IBrowserEngine } from '../../types/contracts';
import { MockPage } from './MockPage';

interface Props {
  snapshot: EngineSnapshot;
  onAction: (fn: () => void) => void;
  engine: IBrowserEngine;
}

const PRESETS = [
  { label: 'home.local', tag: 'Mock Home', url: 'https://home.local', title: 'Home' },
  { label: 'en.wikipedia.org', tag: 'Live Wiki', url: 'https://en.wikipedia.org', title: 'Wikipedia' },
  { label: 'example.com', tag: 'Live Web', url: 'https://example.com', title: 'Example Domain' },
  { label: 'archive.org', tag: 'Live Archive', url: 'https://archive.org', title: 'Internet Archive' },
  { label: 'docs.dev', tag: 'Mock Docs', url: 'https://docs.dev', title: 'Docs' },
];

export function BrowserPanel({ snapshot, onAction, engine }: Props) {
  const activeTab = snapshot.tabs.find((t) => t.id === snapshot.activeTabId) ?? snapshot.tabs[0];
  const currentUrl = activeTab ? activeTab.activeUrl : '';
  const syncKey = `${snapshot.activeTabId}::${currentUrl}::${snapshot.actionLog.length === 0 ? 'fresh' : 'active'}`;

  const [lastSyncKey, setLastSyncKey] = useState(syncKey);
  const [urlInput, setUrlInput] = useState(currentUrl);
  const [searchEngine, setSearchEngine] = useState<'wiki' | 'ddg'>('wiki');

  if (lastSyncKey !== syncKey) {
    setLastSyncKey(syncKey);
    setUrlInput(currentUrl);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        onAction(() => engine.reopenClosedTab());
        return;
      }
      const actions: Record<string, () => void> = {
        ArrowLeft: () => engine.back(),
        ArrowRight: () => engine.forward(),
        '[': () => engine.cyclePrev(),
        ']': () => engine.cycleNext(),
      };
      const fn = actions[e.key];
      if (fn) {
        e.preventDefault();
        onAction(fn);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, onAction]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed || /^https?:\/\//i.test(trimmed) || (trimmed.includes('.') && !/\s/.test(trimmed))) {
      onAction(() => engine.visit(urlInput));
      return;
    }
    const q = encodeURIComponent(trimmed);
    const searchUrl = searchEngine === 'ddg' ? `https://search.live/?engine=ddg&q=${q}` : `https://search.live/?q=${q}`;
    onAction(() => engine.visit(searchUrl, `${searchEngine === 'ddg' ? 'DDG' : 'Search'}: ${trimmed}`));
  };

  const canBack = Boolean(activeTab?.canBack);
  const canForward = Boolean(activeTab?.canForward);
  const navCls = (enabled: boolean) =>
    `inline-flex h-10 w-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border transition ${
      enabled
        ? 'border-slate-700/80 bg-slate-950 text-slate-200 hover:border-cyan-500/40 hover:bg-slate-800 hover:text-cyan-200'
        : 'cursor-not-allowed border-slate-800/80 bg-slate-950/50 text-slate-600'
    }`;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-800/90 bg-slate-900/75 shadow-lg shadow-black/40 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-t-xl border-b border-slate-800/80 bg-slate-950/90 px-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
          {snapshot.tabs.map((tab) => {
            const isActive = tab.id === snapshot.activeTabId;
            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => onAction(() => engine.switchTab(tab.id))}
                className={`group flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  isActive
                    ? 'border-slate-700/80 border-t-2 border-t-cyan-400 bg-slate-900 text-cyan-300 shadow-[0_0_15px_rgba(34,211,238,0.15)]'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:bg-slate-900/60 hover:text-slate-200'
                }`}
              >
                <span className="rounded border border-slate-800 bg-slate-950/90 px-1.5 py-0.5 font-mono text-[10px] text-cyan-400/90">
                  {tab.id}
                </span>
                <span className="max-w-[120px] truncate">{tab.title}</span>
                <button
                  type="button"
                  aria-label={`Duplicate ${tab.id}`}
                  title={`Duplicate ${tab.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction(() => engine.duplicateTab(tab.id));
                  }}
                  className="rounded p-1 text-slate-500 transition hover:bg-cyan-950/80 hover:text-cyan-300"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Close ${tab.id}`}
                  title={`Close ${tab.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction(() => engine.closeTab(tab.id));
                  }}
                  className="rounded p-1 text-slate-500 transition hover:bg-rose-950/80 hover:text-rose-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAction(() => engine.openTab())}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-cyan-500/40 bg-cyan-500/20 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/30"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            New Tab
          </button>

          <button
            type="button"
            disabled={snapshot.closedTabCount === 0}
            title="Reopen Closed Tab (Alt + Shift + T)"
            onClick={() => onAction(() => engine.reopenClosedTab())}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              snapshot.closedTabCount > 0
                ? 'border-violet-500/40 bg-violet-500/20 text-violet-200 hover:bg-violet-500/30'
                : 'cursor-not-allowed border-slate-800 bg-slate-950/50 text-slate-600'
            }`}
          >
            <Undo2 className="h-3.5 w-3.5 shrink-0" />
            Reopen Closed ({snapshot.closedTabCount})
          </button>

          <div
            role="group"
            aria-label="Tab cycle mode"
            className="inline-flex shrink-0 items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]"
          >
            <span className="whitespace-nowrap px-1.5 font-medium text-slate-500">Cycle:</span>
            {(['SEQUENTIAL', 'MRU'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onAction(() => engine.setCycleMode(mode))}
                className={`whitespace-nowrap rounded-md px-2 py-1 font-semibold transition ${
                  snapshot.cycleMode === mode
                    ? 'bg-slate-800 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode === 'SEQUENTIAL' ? 'Sequential' : 'MRU'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onAction(() => engine.cyclePrev())}
            title={`Cycle Previous Tab (${snapshot.cycleMode}, Alt + [)`}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:bg-slate-800 hover:text-cyan-200"
          >
            <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
            Prev
          </button>

          <button
            type="button"
            onClick={() => onAction(() => engine.cycleNext())}
            title={`Cycle Next Tab (${snapshot.cycleMode}, Alt + ])`}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:bg-slate-800 hover:text-cyan-200"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </div>

      <div className="border-b border-slate-800/80 bg-slate-900/60 px-4 py-3">
        <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Back"
            aria-disabled={!canBack}
            title={canBack ? 'Back (Alt + Left)' : 'At first page'}
            onClick={() => onAction(() => engine.back())}
            className={navCls(canBack)}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Forward"
            aria-disabled={!canForward}
            title={canForward ? 'Forward (Alt + Right)' : 'At latest page'}
            onClick={() => onAction(() => engine.forward())}
            className={navCls(canForward)}
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <input
            type="text"
            aria-label="Address bar"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Enter URL or search topic (e.g. docs.dev or linked list)"
            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-700/80 bg-slate-950 px-3.5 font-mono text-sm text-cyan-100 placeholder-slate-500 outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50"
          />
          <button
            type="submit"
            className="h-10 shrink-0 whitespace-nowrap rounded-lg border border-cyan-500/40 bg-cyan-500/20 px-5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/30"
          >
            Go
          </button>
        </form>

        {snapshot.lastError && (
          <div
            role="alert"
            className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-rose-500/50 bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-200"
          >
            <div className="flex min-w-0 items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{snapshot.lastError}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => onAction(() => engine.clearError())}
              className="shrink-0 whitespace-nowrap rounded p-1 text-rose-300 hover:bg-rose-900/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-800/80 bg-slate-950/60 px-4 py-2">
        <div
          role="group"
          aria-label="Default search engine"
          className="inline-flex shrink-0 items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]"
        >
          <span className="whitespace-nowrap px-1.5 font-medium text-slate-500">Search:</span>
          {(['wiki', 'ddg'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setSearchEngine(p)}
              className={`whitespace-nowrap rounded-md px-2 py-1 font-semibold transition ${
                searchEngine === p
                  ? p === 'wiki'
                    ? 'bg-slate-800 text-cyan-300'
                    : 'bg-slate-800 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {p === 'wiki' ? 'Wiki' : 'DuckDuckGo'}
            </button>
          ))}
        </div>

        <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Presets:
        </span>
        {PRESETS.map((preset) => (
          <button
            key={preset.url}
            type="button"
            onClick={() => onAction(() => engine.visit(preset.url, preset.title))}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              activeTab?.activeUrl === preset.url
                ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700/80 bg-slate-950/80 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-300'
            }`}
          >
            <span className="font-mono">{preset.label}</span>
            <span className="text-[10px] opacity-70">({preset.tag})</span>
          </button>
        ))}
        <span className="ml-auto hidden shrink-0 whitespace-nowrap pl-2 font-mono text-[11px] text-slate-500 md:inline">
          Alt+Left/Right • Alt+[/] • Alt+Shift+T
        </span>
      </div>

      <MockPage snapshot={snapshot} onAction={onAction} engine={engine} />
    </section>
  );
}
