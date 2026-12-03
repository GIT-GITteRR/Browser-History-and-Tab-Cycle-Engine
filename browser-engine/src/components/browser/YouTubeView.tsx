import { type FormEvent, useState } from 'react';
import { ArrowLeft, ExternalLink, Play, Video } from 'lucide-react';
import type { IBrowserEngine } from '../../types/contracts';
import { extractYouTubeVideoId } from './siteRouting';

interface YouTubeViewProps {
  url: string;
  onAction: (fn: () => void) => void;
  engine: IBrowserEngine;
}

const PRESET_VIDEOS = [
  { id: 'njTh_OwMljA', title: 'Data Structures: Linked Lists' },
  { id: 'RBSGKlAvoiM', title: 'Data Structures Full Course' },
  { id: '0IAPZzGSbME', title: 'Introduction to Algorithms' },
  { id: 'aqz-KE-bpKQ', title: 'Big Buck Bunny 4K Demo' },
];

export function YouTubeView({ url, onAction, engine }: YouTubeViewProps) {
  const videoId = extractYouTubeVideoId(url);
  const [pastedUrl, setPastedUrl] = useState('');

  if (videoId) {
    const preset = PRESET_VIDEOS.find((v) => v.id === videoId);
    return (
      <div className="rounded-b-xl bg-slate-950/90 text-slate-200">
        <div className="w-full overflow-hidden bg-black">
          <iframe
            key={videoId}
            src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`}
            title={preset?.title ?? `YouTube Video ${videoId}`}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="aspect-video w-full border-0 bg-black"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-slate-900/70 px-4 py-3">
          <button
            type="button"
            onClick={() => onAction(() => engine.visit('https://www.youtube.com', 'YouTube'))}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-200"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            Back to YouTube Home
          </button>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
          >
            Watch on YouTube
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </a>
        </div>
      </div>
    );
  }

  const handlePlayLink = (e: FormEvent) => {
    e.preventDefault();
    let ok = false;
    onAction(() => {
      ok = engine.visit(pastedUrl);
    });
    if (ok) setPastedUrl('');
  };

  return (
    <div className="min-h-[520px] rounded-b-xl bg-slate-950/90 p-5 text-slate-200">
      <div className="mb-5 rounded-xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Video className="h-4 w-4 shrink-0 text-rose-400" />
            <span className="text-xs font-semibold uppercase tracking-widest text-cyan-400/90">YouTube Player Console</span>
          </div>
          <a
            href="https://www.youtube.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-rose-500/40 hover:text-rose-200"
          >
            Search YouTube
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </a>
        </div>
        <form onSubmit={handlePlayLink} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            aria-label="Paste YouTube Link"
            value={pastedUrl}
            onChange={(e) => setPastedUrl(e.target.value)}
            placeholder="Paste YouTube Link (watch, shorts, or youtu.be)..."
            className="h-10 min-w-[200px] flex-1 rounded-lg border border-slate-700/80 bg-slate-950 px-3.5 font-mono text-xs text-cyan-100 placeholder-slate-500 outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50"
          />
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-500/40 bg-rose-500/20 px-4 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/30"
          >
            <Play className="h-3.5 w-3.5 shrink-0" />
            Play
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {PRESET_VIDEOS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => onAction(() => engine.visit(`https://www.youtube.com/watch?v=${v.id}`, v.title))}
            className="group overflow-hidden rounded-xl border border-slate-800 bg-slate-900/90 text-left transition hover:border-cyan-400/50 hover:bg-slate-800/80"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
              <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt={v.title} className="h-full w-full object-cover transition group-hover:scale-[1.02]" />
              <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-slate-950/85 px-2 py-1 text-[10px] font-bold text-rose-300">
                <Play className="h-3 w-3 shrink-0" />
                Play
              </span>
            </div>
            <div className="p-3">
              <div className="truncate text-xs font-semibold text-slate-100">{v.title}</div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-400">{v.id}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
