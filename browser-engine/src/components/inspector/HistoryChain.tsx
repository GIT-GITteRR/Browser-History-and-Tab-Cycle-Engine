import type { EngineSnapshot, HistoryNodeView, IBrowserEngine } from '../../types/contracts';

interface Props {
  snapshot: EngineSnapshot;
  onAction: (fn: () => void) => void;
  engine: IBrowserEngine;
}

const isBrokenNode = (nodes: HistoryNodeView[], i: number) =>
  i === 0 ? nodes[0].prevId !== null : nodes[i].prevId !== nodes[i - 1].id;

export function HistoryChain({ snapshot, onAction, engine }: Props) {
  const activeTab = snapshot.tabs.find((t) => t.id === snapshot.activeTabId) ?? snapshot.tabs[0];
  const nodes = activeTab ? activeTab.nodes : [];

  return (
    <section className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-5 shadow-lg shadow-black/40 backdrop-blur-md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-cyan-400/90">
            Live Doubly Linked List ({activeTab?.id ?? 'none'})
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Active tab history chain ({nodes.length} node{nodes.length === 1 ? '' : 's'}) • Click any node to jump
          </p>
        </div>

        {activeTab && (
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            <span className="whitespace-nowrap rounded border border-violet-500/40 bg-violet-500/20 px-2.5 py-1 text-violet-300">
              HEAD: {activeTab.headId ?? 'null'}
            </span>
            <span className="whitespace-nowrap rounded border border-cyan-400/50 bg-cyan-500/20 px-2.5 py-1 font-semibold text-cyan-200">
              CURRENT: {activeTab.currentId ?? 'null'}
            </span>
            <span className="whitespace-nowrap rounded border border-indigo-500/40 bg-indigo-500/20 px-2.5 py-1 text-indigo-300">
              TAIL: {activeTab.tailId ?? 'null'}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-stretch gap-3 overflow-x-auto pb-2">
        {nodes.map((node, index) => {
          const isHead = activeTab?.headId === node.id;
          const isCurrent = activeTab?.currentId === node.id;
          const isTail = activeTab?.tailId === node.id;
          const broken = isBrokenNode(nodes, index);
          const cardClass = broken
            ? 'border-rose-500 bg-rose-950/50 text-rose-100 shadow-[0_0_20px_rgba(244,63,94,0.25)]'
            : isCurrent
              ? 'border-cyan-400 bg-cyan-950/30 text-slate-100 shadow-[0_0_20px_rgba(34,211,238,0.25)]'
              : 'border-slate-700/80 bg-slate-950/90 text-slate-200 hover:border-cyan-400/60 hover:bg-slate-900';

          return (
            <div key={node.id} className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                title={`Jump to ${node.url}`}
                onClick={() => onAction(() => engine.jumpToNode(node.id))}
                className={`min-w-[175px] max-w-[225px] cursor-pointer space-y-1.5 rounded-lg border p-3.5 text-left transition ${cardClass}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="whitespace-nowrap rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                    {node.id}
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {isHead && (
                      <span className="whitespace-nowrap rounded border border-violet-500/40 bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                        HEAD
                      </span>
                    )}
                    {isCurrent && (
                      <span className="whitespace-nowrap rounded border border-cyan-400/60 bg-cyan-500/30 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                        CURRENT
                      </span>
                    )}
                    {isTail && (
                      <span className="whitespace-nowrap rounded border border-indigo-500/40 bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300">
                        TAIL
                      </span>
                    )}
                  </div>
                </div>
                <div className="truncate font-mono text-xs font-semibold text-slate-100" title={node.url}>
                  {node.url}
                </div>
                <div className="truncate text-[11px] text-slate-400" title={node.title}>
                  {node.title}
                </div>
                <div
                  className={`whitespace-nowrap rounded border px-2 py-1.5 font-mono text-[11px] ${
                    broken
                      ? 'border-rose-500/50 bg-rose-950/80 text-rose-200'
                      : 'border-slate-800 bg-slate-900/90 text-slate-300'
                  }`}
                >
                  [{node.prevId ?? 'null'}] &lt;- URL -&gt; [{node.nextId ?? 'null'}]
                </div>
              </button>

              {index < nodes.length - 1 && (
                <span aria-hidden="true" className="shrink-0 select-none text-lg font-bold text-cyan-500/70">
                  ⇄
                </span>
              )}
            </div>
          );
        })}
      </div>

      {snapshot.lastPrunedUrls.length > 0 && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 font-mono text-xs font-semibold text-rose-300"
        >
          Replaced Forward History: {snapshot.lastPrunedUrls.join(', ')}
        </div>
      )}
    </section>
  );
}
