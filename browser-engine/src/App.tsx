import { useCallback, useState } from 'react';
import { Download, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { BrowserPanel } from './components/browser/BrowserPanel';
import { DiagnosticConsole } from './components/inspector/DiagnosticConsole';
import { HistoryChain } from './components/inspector/HistoryChain';
import { BrowserEngine } from './engine/BrowserEngine';

const engine = new BrowserEngine();

export function App() {
  const [snapshot, setSnapshot] = useState(() => engine.getSnapshot());
  const runAction = useCallback((fn: () => void) => {
    fn();
    setSnapshot(engine.getSnapshot());
  }, []);

  const ok = snapshot.consistency.allPassed;
  const totalRules = snapshot.consistency.rules.length || 5;
  const passedRules = snapshot.consistency.rules.filter((rule) => rule.passed).length;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#060913] bg-[radial-gradient(ellipse_at_top,_rgba(6,182,212,0.12),_transparent_60%)] text-slate-100">
      <header className="sticky top-0 z-10 border-b border-cyan-500/20 bg-slate-900/70 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div>
            <h1 className="bg-gradient-to-r from-cyan-400 to-violet-400 bg-clip-text text-lg font-bold tracking-tight text-transparent sm:text-xl">
              Browser History &amp; Tab Cycle Engine
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Live doubly-linked history visualizer, circular tab cycler, and real-time invariant console
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold ${
                ok
                  ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
                  : 'border-rose-500/50 bg-rose-950/70 text-rose-300 shadow-[0_0_15px_rgba(244,63,94,0.2)]'
              }`}
            >
              {ok ? <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> : <ShieldAlert className="h-3.5 w-3.5 shrink-0" />}
              {ok ? `${passedRules}/${totalRules} CONSISTENT` : 'CORRUPTED'}
            </span>

            <a
              href="/Built-In-Functions-and-Languages-Guide.pdf"
              download="Built-In-Functions-and-Languages-Guide.pdf"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              Built-ins PDF
            </a>

            <button
              type="button"
              onClick={() => runAction(() => engine.reset())}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-900/80 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/40 hover:bg-slate-800 hover:text-cyan-200"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              Reset Demo
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <div className="min-w-0 xl:col-span-7">
            <BrowserPanel snapshot={snapshot} onAction={runAction} engine={engine} />
          </div>
          <div className="min-w-0 space-y-6 xl:col-span-5">
            <HistoryChain snapshot={snapshot} onAction={runAction} engine={engine} />
            <DiagnosticConsole snapshot={snapshot} onAction={runAction} engine={engine} />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
