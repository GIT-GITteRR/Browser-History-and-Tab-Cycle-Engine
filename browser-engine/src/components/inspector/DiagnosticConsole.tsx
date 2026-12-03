import { type ChangeEvent, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Download,
  ListOrdered,
  Play,
  ShieldCheck,
  Terminal,
  Upload,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { EngineSnapshot, IBrowserEngine, StressTestResult } from '../../types/contracts';

interface Props {
  snapshot: EngineSnapshot;
  onAction: (fn: () => void) => void;
  engine: IBrowserEngine;
}

type ConsoleTab = 'consistency' | 'log' | 'script';
type StatusFilter = 'ALL' | 'OK' | 'BLOCKED' | 'ERROR';

const DEFAULT_SCRIPT = 'VISIT docs.dev\nVISIT news.app\nBACK\nVISIT shop.demo\nOPEN\nNEXT';
const STATUS_BADGE: Record<'OK' | 'BLOCKED' | 'ERROR', string> = {
  OK: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  BLOCKED: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  ERROR: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
};

export function DiagnosticConsole({ snapshot, onAction, engine }: Props) {
  const [activeTab, setActiveTab] = useState<ConsoleTab>('consistency');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [stressResult, setStressResult] = useState<StressTestResult | null>(null);
  const [scriptText, setScriptText] = useState(DEFAULT_SCRIPT);
  const [scriptRan, setScriptRan] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const rules = snapshot.consistency.rules;
  const totalRules = rules.length || 5;
  const passedRules = rules.filter((r) => r.passed).length;
  const needsRepair = snapshot.isCorrupted || !snapshot.consistency.allPassed;
  const showStress = Boolean(stressResult && snapshot.actionLog.length > 0 && !snapshot.isCorrupted);

  const log = snapshot.actionLog;
  const okCount = log.filter((i) => i.status === 'OK').length;
  const blockedCount = log.filter((i) => i.status === 'BLOCKED').length;
  const errorCount = log.filter((i) => i.status === 'ERROR').length;
  const filteredLog = [...log]
    .reverse()
    .filter((i) => statusFilter === 'ALL' || i.status === statusFilter);

  const handleExport = () => {
    const url = URL.createObjectURL(new Blob([engine.exportJson()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'browser-session.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImport = (raw: string) => {
    let ok = false;
    onAction(() => {
      ok = engine.importJson(raw);
    });
    if (ok) {
      setImportDraft('');
      setShowImport(false);
    }
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      onAction(() => engine.importJson('{"error":"Session file exceeds 1 MB limit"}'));
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setImportDraft(content);
      handleImport(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const tabBtn = (id: ConsoleTab, label: string, Icon: typeof ShieldCheck) => (
    <button
      type="button"
      onClick={() => setActiveTab(id)}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-2 text-xs font-semibold transition ${
        activeTab === id
          ? 'bg-slate-800 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.12)]'
          : 'text-slate-400 hover:bg-slate-900/60 hover:text-slate-200'
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {label}
    </button>
  );

  const filterPill = (value: StatusFilter, label: string) => (
    <button
      type="button"
      onClick={() => setStatusFilter(value)}
      className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
        statusFilter === value
          ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
          : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
      }`}
    >
      {label}
    </button>
  );

  return (
    <section className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-5 shadow-lg shadow-black/40 backdrop-blur-md">
      <div className="mb-5 grid grid-cols-3 gap-1 rounded-lg border border-slate-800/80 bg-slate-950 p-1">
        {tabBtn('consistency', `Consistency (${passedRules}/${totalRules})`, ShieldCheck)}
        {tabBtn('log', 'Action Log', ListOrdered)}
        {tabBtn('script', 'Batch Script', Terminal)}
      </div>

      {activeTab === 'consistency' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              Invariant Verification
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                needsRepair
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {needsRepair ? 'INCONSISTENCY DETECTED' : 'ALL 5 CHECKS PASSED'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              disabled={snapshot.isCorrupted}
              onClick={() => onAction(() => setStressResult(engine.runStressTest(200)))}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Zap className="h-3.5 w-3.5 shrink-0" />
              200-Step Stress Test
            </button>
            <button
              type="button"
              onClick={() =>
                onAction(() => {
                  engine.simulateCorruption();
                  setStressResult(null);
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
            >
              <Bug className="h-3.5 w-3.5 shrink-0" />
              Simulate Pointer Bug
            </button>
            <button
              type="button"
              disabled={!needsRepair}
              onClick={() =>
                onAction(() => {
                  engine.recover();
                  setStressResult(null);
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Wrench className="h-3.5 w-3.5 shrink-0" />
              Auto-Repair
            </button>
          </div>

          {showStress && stressResult && (
            <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              Stress Test Result: {stressResult.passed}/{stressResult.steps} steps consistent
            </div>
          )}

          <ul className="space-y-2">
            {rules.map((rule) => (
              <li
                key={rule.id}
                className={`flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-xs ${
                  rule.passed
                    ? 'border-slate-800 bg-slate-950/70 text-slate-200'
                    : 'border-rose-500/40 bg-rose-950/25 text-rose-200'
                }`}
              >
                <div>
                  <div className="font-semibold">{rule.name}</div>
                  <div className="text-[11px] text-slate-400">{rule.message}</div>
                </div>
                {rule.passed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeTab === 'log' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterPill('ALL', `All (${log.length})`)}
            {filterPill('OK', `OK (${okCount})`)}
            {filterPill('BLOCKED', `Blocked (${blockedCount})`)}
            {filterPill('ERROR', `Error (${errorCount})`)}
          </div>

          <div className="max-h-[340px] overflow-auto rounded-lg border border-slate-800/80 bg-slate-950">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-900 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-2.5 py-2">#</th>
                  <th className="px-2.5 py-2">Time</th>
                  <th className="px-2.5 py-2">Action</th>
                  <th className="px-2.5 py-2">Tab</th>
                  <th className="px-2.5 py-2">Detail</th>
                  <th className="px-2.5 py-2">Status</th>
                  <th className="px-2.5 py-2">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredLog.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                      No matching operations recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredLog.map((item) => (
                    <tr key={item.seq} className="hover:bg-slate-900/50">
                      <td className="px-2.5 py-2 font-mono text-slate-500">{item.seq}</td>
                      <td className="px-2.5 py-2 font-mono text-[11px] text-slate-400">{item.time}</td>
                      <td className="px-2.5 py-2 font-mono font-semibold text-cyan-300">{item.action}</td>
                      <td className="px-2.5 py-2 font-mono text-slate-300">{item.tabId ?? '-'}</td>
                      <td className="px-2.5 py-2 text-slate-300">
                        <div>{item.detail}</div>
                        {item.prunedUrls.length > 0 && (
                          <div className="text-[11px] text-amber-300">
                            Pruned: {item.prunedUrls.join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${STATUS_BADGE[item.status]}`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td
                        className={`px-2.5 py-2 font-mono text-[11px] font-semibold ${
                          item.consistent ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {item.consistent ? 'PASS' : 'FAIL'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'script' && (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-[11px] text-slate-400">
            Commands: <span className="font-mono text-cyan-300">VISIT &lt;url&gt;</span>,{' '}
            <span className="font-mono text-cyan-300">BACK</span>,{' '}
            <span className="font-mono text-cyan-300">FORWARD</span>,{' '}
            <span className="font-mono text-cyan-300">OPEN [url]</span>,{' '}
            <span className="font-mono text-cyan-300">SWITCH &lt;id&gt;</span>,{' '}
            <span className="font-mono text-cyan-300">NEXT</span>,{' '}
            <span className="font-mono text-cyan-300">PREV</span>,{' '}
            <span className="font-mono text-cyan-300">CLOSE &lt;id&gt;</span>
          </div>

          <textarea
            aria-label="Batch command script"
            rows={7}
            value={scriptText}
            onChange={(e) => setScriptText(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-cyan-100 outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onAction(() => engine.runCommandScript(scriptText));
                setScriptRan(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/30"
            >
              <Play className="h-3.5 w-3.5 shrink-0" />
              Run Commands
            </button>

            {scriptRan && (
              <button
                type="button"
                onClick={() => setActiveTab('log')}
                className="text-xs font-semibold text-cyan-300 hover:text-cyan-200"
              >
                Script executed — view Action Log ({log.length}) →
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800/80 pt-4">
        <div className="font-mono text-[11px] text-slate-400">
          {snapshot.cycleMode} order:{' '}
          {(snapshot.cycleMode === 'MRU' ? snapshot.mruOrder : snapshot.tabs.map((t) => t.id)).join(
            ' → ',
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-200"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => setShowImport((prev) => !prev)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/25"
          >
            <Upload className="h-3.5 w-3.5 shrink-0" />
            Import JSON
          </button>
        </div>
      </div>

      {showImport && (
        <div className="mt-4 rounded-xl border border-cyan-500/30 bg-slate-950/90 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-widest text-cyan-400/90">
              Import Session JSON
            </span>
            <button
              type="button"
              aria-label="Close import modal"
              onClick={() => setShowImport(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFile}
            className="hidden"
          />
          <textarea
            aria-label="Paste session JSON"
            rows={5}
            value={importDraft}
            onChange={(e) => setImportDraft(e.target.value)}
            placeholder='Paste exported JSON here (e.g. {"tabs": [...]}) or choose a .json file...'
            className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 font-mono text-xs text-cyan-100 placeholder-slate-500 outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-200"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" />
              Choose .json File
            </button>
            <button
              type="button"
              onClick={() => handleImport(importDraft)}
              className="whitespace-nowrap rounded-lg border border-cyan-500/40 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/30"
            >
              Load Session
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
