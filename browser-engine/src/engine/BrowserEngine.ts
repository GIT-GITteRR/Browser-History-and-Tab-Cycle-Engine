import type {
  ActionLogItem,
  ConsistencyReport,
  CycleMode,
  EngineSnapshot,
  IBrowserEngine,
  StressTestResult,
} from '../types/contracts';
import { checkConsistency, type TabRecord } from './ConsistencyChecker';
import { HistoryList, HistoryNode } from './HistoryList';

const DEFAULT_HOME_URL = 'https://home.local';
const PRESET_TITLES: Record<string, string> = {
  'https://home.local': 'Home',
  'https://docs.dev': 'Docs',
  'https://news.app': 'News',
  'https://shop.demo': 'Shop',
  'https://search.io': 'Search',
};

const MAX_LOG_ENTRIES = 1000;
const MAX_CLOSED_TABS = 10;
const MAX_URL_LENGTH = 2048;
const MAX_IMPORT_JSON_CHARS = 1_000_000;
const MAX_IMPORT_TABS = 50;
const MAX_IMPORT_NODES_PER_TAB = 500;
const MAX_SCRIPT_LINES = 500;
const MAX_STRESS_STEPS = 2000;
const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SAFE_TAB_ID_PATTERN = /^[a-zA-Z0-9_-]{1,40}$/;

type UrlParseResult = { ok: true; url: string; defaultTitle: string } | { ok: false; error: string };

/** Normalizes and validates user URLs cleanly without throwing. */
export function normalizeUrl(raw: string): UrlParseResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'URL cannot be empty. Enter a web address such as docs.dev.' };
  if (trimmed.length > MAX_URL_LENGTH) return { ok: false, error: `URL exceeds maximum length of ${MAX_URL_LENGTH} characters.` };
  if (/\s/.test(trimmed)) return { ok: false, error: 'URL cannot contain spaces.' };
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
  }

  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (parsed.username || parsed.password) {
      return { ok: false, error: 'URLs containing embedded username or password credentials are not allowed.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes('.') || host.startsWith('.') || host.endsWith('.') || host.includes('..') || host.split('.').some((p) => !p)) {
      return { ok: false, error: `Invalid URL "${trimmed}". Please include a valid domain such as docs.dev.` };
    }
    const suffix = parsed.pathname === '/' && !parsed.search && !parsed.hash ? '' : `${parsed.pathname}${parsed.search}${parsed.hash}`;
    const url = `${parsed.protocol}//${parsed.host.toLowerCase()}${suffix}`;
    return { ok: true, url, defaultTitle: PRESET_TITLES[url] ?? host };
  } catch {
    return { ok: false, error: `Invalid URL "${trimmed}". Please enter a valid web address.` };
  }
}

/** Core browser engine managing tabs, doubly-linked history, cycling, session JSON, and invariants. */
export class BrowserEngine implements IBrowserEngine {
  private tabs: TabRecord[] = [];
  private activeTabId = '';
  private closedTabs: Array<{ title: string; history: HistoryList }> = [];
  private cycleMode: CycleMode = 'SEQUENTIAL';
  private mruOrder: string[] = [];
  private nextTabNumber = 1;
  private nextNodeNumber = 1;
  private nextSeqNumber = 1;
  private lastPrunedUrls: string[] = [];
  private lastError: string | null = null;
  private actionLog: ActionLogItem[] = [];
  private consistency: ConsistencyReport = { allPassed: true, checkedAt: 0, rules: [] };
  private isCorrupted = false;

  constructor() {
    this.reset();
  }

  private createNodeId = (): string => `n${this.nextNodeNumber++}`;

  private getActiveTab(): TabRecord | undefined {
    return this.tabs.find((t) => t.id === this.activeTabId);
  }

  private promoteMru(tabId: string): void {
    this.mruOrder = [tabId, ...this.mruOrder.filter((id) => id !== tabId)];
  }

  private finalizeAction(
    action: string,
    tag: string,
    tabId: string | null,
    detail: string,
    status: 'OK' | 'BLOCKED' | 'ERROR',
    prunedUrls: string[] = [],
  ): void {
    this.consistency = checkConsistency(this.tabs, this.activeTabId, tag);
    this.isCorrupted = !this.consistency.allPassed;
    this.actionLog.push({
      seq: this.nextSeqNumber++,
      time: new Date().toLocaleTimeString('en-US', { hour12: false }),
      action,
      tabId,
      detail,
      status,
      prunedUrls: [...prunedUrls],
      consistent: this.consistency.allPassed,
    });
    if (this.actionLog.length > MAX_LOG_ENTRIES) {
      this.actionLog = this.actionLog.slice(this.actionLog.length - MAX_LOG_ENTRIES);
    }
  }

  private ok(action: string, detail: string, tabId: string | null = this.activeTabId, pruned: string[] = [], tag = action): true {
    this.lastError = null;
    this.lastPrunedUrls = pruned;
    this.finalizeAction(action, tag, tabId, detail, 'OK', pruned);
    return true;
  }

  private fail(action: string, msg: string, status: 'BLOCKED' | 'ERROR' = 'ERROR', tag = action, tabId: string | null = this.activeTabId): false {
    this.lastError = msg;
    this.lastPrunedUrls = [];
    this.finalizeAction(action, tag, tabId, msg, status);
    return false;
  }

  getSnapshot(): EngineSnapshot {
    return {
      tabs: this.tabs.map(({ id, history }) => ({
        id,
        title: history.current?.title ?? 'Empty',
        activeUrl: history.current?.url ?? '',
        nodes: history.toArray(),
        headId: history.head?.id ?? null,
        tailId: history.tail?.id ?? null,
        currentId: history.current?.id ?? null,
        canBack: Boolean(history.current?.prev),
        canForward: Boolean(history.current?.next),
      })),
      activeTabId: this.activeTabId,
      closedTabCount: this.closedTabs.length,
      cycleMode: this.cycleMode,
      mruOrder: [...this.mruOrder],
      lastPrunedUrls: [...this.lastPrunedUrls],
      lastError: this.lastError,
      actionLog: this.actionLog.map((item) => ({ ...item, prunedUrls: [...item.prunedUrls] })),
      consistency: { ...this.consistency, rules: this.consistency.rules.map((r) => ({ ...r })) },
      isCorrupted: this.isCorrupted,
    };
  }

  visit(url: string, title?: string): boolean {
    const tab = this.getActiveTab();
    if (!tab) return this.fail('VISIT', 'No active tab available.', 'ERROR', 'VISIT_REJECTED', null);
    const parsed = normalizeUrl(url);
    if (!parsed.ok) return this.fail('VISIT', parsed.error, 'ERROR', 'VISIT_REJECTED', tab.id);

    const pruned = tab.history.visit(parsed.url, title?.trim() || parsed.defaultTitle);
    const detail = pruned.length ? `Visited ${parsed.url} (pruned ${pruned.length} forward page(s))` : `Visited ${parsed.url}`;
    return this.ok('VISIT', detail, tab.id, pruned, 'VISIT');
  }

  back(): boolean {
    const tab = this.getActiveTab();
    if (!tab) return this.fail('BACK', 'No active tab available.', 'ERROR', 'BACK', null);
    if (!tab.history.back()) return this.fail('BACK', 'Already at the first page in this tab.', 'BLOCKED', 'BACK', tab.id);
    return this.ok('BACK', `Moved back to ${tab.history.current?.url ?? ''}`, tab.id);
  }

  forward(): boolean {
    const tab = this.getActiveTab();
    if (!tab) return this.fail('FORWARD', 'No active tab available.', 'ERROR', 'FORWARD', null);
    if (!tab.history.forward()) return this.fail('FORWARD', 'Already at the latest page in this tab.', 'BLOCKED', 'FORWARD', tab.id);
    return this.ok('FORWARD', `Moved forward to ${tab.history.current?.url ?? ''}`, tab.id);
  }

  openTab(url?: string): boolean {
    const parsed = normalizeUrl(url === undefined ? DEFAULT_HOME_URL : url);
    if (!parsed.ok) return this.fail('OPEN_TAB', parsed.error, 'ERROR', 'OPEN_TAB_REJECTED');

    const newTab: TabRecord = {
      id: `tab-${this.nextTabNumber++}`,
      history: new HistoryList(parsed.url, parsed.defaultTitle, this.createNodeId),
    };
    this.tabs.push(newTab);
    this.activeTabId = newTab.id;
    this.promoteMru(newTab.id);
    return this.ok('OPEN_TAB', `Opened ${newTab.id} at ${parsed.url}`, newTab.id);
  }

  closeTab(tabId: string): boolean {
    const idx = this.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return this.fail('CLOSE_TAB', `Cannot close tab "${tabId}": tab does not exist.`);
    if (this.tabs.length <= 1) return this.fail('CLOSE_TAB', 'Cannot close the last remaining tab.', 'BLOCKED', 'CLOSE_TAB', tabId);

    const [closed] = this.tabs.splice(idx, 1);
    this.closedTabs.push({ title: closed.history.current?.title ?? 'Closed Tab', history: closed.history });
    if (this.closedTabs.length > MAX_CLOSED_TABS) this.closedTabs.shift();
    this.mruOrder = this.mruOrder.filter((id) => id !== tabId);

    const closingActive = tabId === this.activeTabId;
    if (closingActive) {
      this.activeTabId = this.tabs[Math.max(0, idx - 1)].id;
      this.promoteMru(this.activeTabId);
    }
    return this.ok('CLOSE_TAB', closingActive ? `Closed ${tabId}; switched focus to ${this.activeTabId}` : `Closed ${tabId}`, tabId);
  }

  reopenClosedTab(): boolean {
    const entry = this.closedTabs.pop();
    if (!entry) return this.fail('REOPEN_TAB', 'No closed tabs to reopen.', 'BLOCKED');

    const restored: TabRecord = { id: `tab-${this.nextTabNumber++}`, history: entry.history.clone(this.createNodeId) };
    this.tabs.push(restored);
    this.activeTabId = restored.id;
    this.promoteMru(restored.id);
    return this.ok('REOPEN_TAB', `Reopened "${entry.title}" as ${restored.id}`, restored.id);
  }

  duplicateTab(tabId: string): boolean {
    const idx = this.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return this.fail('DUPLICATE_TAB', `Cannot duplicate "${tabId}": tab does not exist.`);

    const dup: TabRecord = { id: `tab-${this.nextTabNumber++}`, history: this.tabs[idx].history.clone(this.createNodeId) };
    this.tabs.splice(idx + 1, 0, dup);
    this.activeTabId = dup.id;
    this.promoteMru(dup.id);
    return this.ok('DUPLICATE_TAB', `Duplicated ${tabId} into ${dup.id}`, dup.id);
  }

  switchTab(tabId: string): boolean {
    const target = this.tabs.find((t) => t.id === tabId);
    if (!target) return this.fail('SWITCH_TAB', `Cannot switch to "${tabId}": tab does not exist.`);
    this.activeTabId = target.id;
    this.promoteMru(target.id);
    return this.ok('SWITCH_TAB', `Switched to ${target.id}`, target.id);
  }

  setCycleMode(mode: CycleMode): void {
    this.cycleMode = mode;
    this.ok('CYCLE_MODE', `Tab cycle mode set to ${mode}`);
  }

  private cycle(step: 1 | -1): boolean {
    const action = step === 1 ? 'CYCLE_NEXT' : 'CYCLE_PREV';
    if (this.tabs.length === 0) return this.fail(action, 'No tabs open to cycle.', 'ERROR', action, null);

    const order = this.cycleMode === 'MRU' && this.mruOrder.length === this.tabs.length
      ? this.mruOrder
      : this.tabs.map((t) => t.id);
    const idx = Math.max(0, order.indexOf(this.activeTabId));
    // Keep mruOrder stable while cycling so repeated Next/Prev reaches every tab cleanly.
    this.activeTabId = order[(idx + step + order.length) % order.length];
    return this.ok(action, `Cycled ${step === 1 ? 'next' : 'previous'} (${this.cycleMode}) to ${this.activeTabId}`);
  }

  cycleNext(): boolean {
    return this.cycle(1);
  }

  cyclePrev(): boolean {
    return this.cycle(-1);
  }

  jumpToNode(nodeId: string): boolean {
    const tab = this.getActiveTab();
    if (!tab) return this.fail('JUMP_NODE', 'No active tab available.', 'ERROR', 'JUMP_NODE', null);
    if (!tab.history.jumpToNode(nodeId)) return this.fail('JUMP_NODE', `History node "${nodeId}" not found in ${tab.id}.`);
    return this.ok('JUMP_NODE', `Jumped to node ${nodeId} (${tab.history.current?.url ?? ''})`, tab.id);
  }

  exportJson(): string {
    return JSON.stringify(
      {
        version: 1,
        activeTabId: this.activeTabId,
        cycleMode: this.cycleMode,
        mruOrder: [...this.mruOrder],
        tabs: this.tabs.map(({ id, history }) => {
          const nodes = history.toArray();
          return {
            id,
            currentIndex: Math.max(0, nodes.findIndex((n) => n.id === history.current?.id)),
            nodes: nodes.map((n) => ({ url: n.url, title: n.title })),
          };
        }),
      },
      null,
      2,
    );
  }

  importJson(rawJson: string): boolean {
    try {
      if (!rawJson.trim()) throw new Error('Session JSON cannot be empty.');
      if (rawJson.length > MAX_IMPORT_JSON_CHARS) throw new Error('Session JSON payload is too large.');
      const parsed: unknown = JSON.parse(rawJson);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('Session JSON must be an object.');
      }

      const data = parsed as Record<string, unknown>;
      if (!Array.isArray(data.tabs) || data.tabs.length === 0) throw new Error('Session JSON must contain a non-empty "tabs" array.');
      if (data.tabs.length > MAX_IMPORT_TABS) throw new Error(`Session JSON cannot exceed ${MAX_IMPORT_TABS} tabs.`);

      const seen = new Set<string>();
      const configs: Array<{ id: string; currentIndex: number; entries: Array<{ url: string; title: string }> }> = [];
      let maxNum = 0;

      for (const rawTab of data.tabs) {
        if (typeof rawTab !== 'object' || rawTab === null || Array.isArray(rawTab)) throw new Error('Each tab entry must be an object.');
        const tabObj = rawTab as Record<string, unknown>;
        const tabId = typeof tabObj.id === 'string' ? tabObj.id.trim() : '';
        if (!tabId || !SAFE_TAB_ID_PATTERN.test(tabId) || RESERVED_KEYS.has(tabId)) {
          throw new Error('Each tab must have a safe alphanumeric "id" (1-40 chars).');
        }
        if (seen.has(tabId)) throw new Error(`Duplicate tab ID "${tabId}" in session JSON.`);
        seen.add(tabId);
        const m = /^tab-(\d+)$/.exec(tabId);
        if (m) maxNum = Math.max(maxNum, Number(m[1]));

        if (!Array.isArray(tabObj.nodes) || tabObj.nodes.length === 0) throw new Error(`Tab "${tabId}" must contain a non-empty "nodes" array.`);
        if (tabObj.nodes.length > MAX_IMPORT_NODES_PER_TAB) throw new Error(`Tab "${tabId}" exceeds ${MAX_IMPORT_NODES_PER_TAB} history nodes.`);

        const entries = tabObj.nodes.map((rawNode) => {
          if (typeof rawNode !== 'object' || rawNode === null || Array.isArray(rawNode)) {
            throw new Error(`Invalid node entry in tab "${tabId}".`);
          }
          const nodeObj = rawNode as Record<string, unknown>;
          const norm = normalizeUrl(typeof nodeObj.url === 'string' ? nodeObj.url : '');
          if (!norm.ok) throw new Error(`Invalid URL in tab "${tabId}": ${norm.error}`);
          const title = typeof nodeObj.title === 'string' ? nodeObj.title.trim().slice(0, 120) : '';
          return { url: norm.url, title: title || norm.defaultTitle };
        });

        let currentIndex = entries.length - 1;
        if (typeof tabObj.currentIndex === 'number') {
          if (!Number.isInteger(tabObj.currentIndex) || tabObj.currentIndex < 0 || tabObj.currentIndex >= entries.length) {
            throw new Error(`Tab "${tabId}" has an out-of-range currentIndex.`);
          }
          currentIndex = tabObj.currentIndex;
        }
        configs.push({ id: tabId, currentIndex, entries });
      }

      this.nextNodeNumber = 1;
      this.nextTabNumber = Math.max(1, maxNum + 1);
      this.tabs = configs.map((c) => ({ id: c.id, history: HistoryList.fromNodes(c.entries, c.currentIndex, this.createNodeId) }));
      const reqActive = typeof data.activeTabId === 'string' ? data.activeTabId : '';
      this.activeTabId = seen.has(reqActive) ? reqActive : this.tabs[0].id;
      this.cycleMode = data.cycleMode === 'MRU' ? 'MRU' : 'SEQUENTIAL';

      const mru: string[] = [];
      if (Array.isArray(data.mruOrder)) {
        for (const id of data.mruOrder) {
          if (typeof id === 'string' && seen.has(id) && !mru.includes(id)) mru.push(id);
        }
      }
      for (const tab of this.tabs) if (!mru.includes(tab.id)) mru.push(tab.id);
      this.mruOrder = mru;
      this.closedTabs = [];
      return this.ok('IMPORT_JSON', `Imported ${this.tabs.length} tab(s) from session JSON`);
    } catch (err: unknown) {
      return this.fail('IMPORT_JSON', `Import failed: ${err instanceof Error ? err.message : 'Invalid session JSON.'}`);
    }
  }

  runCommandScript(text: string): void {
    const lines = text
      .split(/\r?\n/)
      .map((line, i) => ({ line: line.trim(), num: i + 1 }))
      .filter((x) => x.line && !x.line.startsWith('#'));

    if (lines.length === 0) {
      this.fail('SCRIPT', 'Command script is empty. Enter commands such as VISIT docs.dev or BACK.');
      return;
    }
    if (lines.length > MAX_SCRIPT_LINES) {
      this.fail('SCRIPT', `Command script exceeds the ${MAX_SCRIPT_LINES}-line limit.`);
      return;
    }

    const errors: string[] = [];
    for (const { line, num } of lines) {
      const sp = line.search(/\s/);
      const cmd = (sp === -1 ? line : line.slice(0, sp)).toUpperCase();
      const arg = sp === -1 ? '' : line.slice(sp + 1).trim();

      const noArg = (fn: () => boolean) => {
        if (arg) {
          const msg = `Line ${num}: ${cmd} does not take arguments.`;
          this.fail('SCRIPT', msg);
          errors.push(msg);
        } else fn();
      };
      const needArg = (action: string, fn: (a: string) => boolean, tag = action) => {
        if (!arg) {
          const msg = `Line ${num}: ${cmd} requires an argument.`;
          this.fail(action, msg, 'ERROR', tag);
          errors.push(msg);
        } else if (!fn(arg) && this.lastError) {
          errors.push(`Line ${num}: ${this.lastError}`);
        }
      };

      if (cmd === 'VISIT') needArg('VISIT', (u) => this.visit(u), 'VISIT_REJECTED');
      else if (cmd === 'BACK') noArg(() => this.back());
      else if (cmd === 'FORWARD') noArg(() => this.forward());
      else if (cmd === 'OPEN') {
        if (!this.openTab(arg || undefined) && this.lastError) errors.push(`Line ${num}: ${this.lastError}`);
      }
      else if (cmd === 'SWITCH') needArg('SWITCH_TAB', (id) => this.switchTab(id));
      else if (cmd === 'NEXT') noArg(() => this.cycleNext());
      else if (cmd === 'PREV') noArg(() => this.cyclePrev());
      else if (cmd === 'CLOSE') needArg('CLOSE_TAB', (id) => this.closeTab(id));
      else {
        const msg = `Line ${num}: Unknown command "${cmd}".`;
        this.fail('SCRIPT', msg);
        errors.push(msg);
      }
    }

    if (errors.length > 0) {
      this.lastError = errors.length === 1 ? errors[0] : `Script finished with ${errors.length} error(s). Latest: ${errors[errors.length - 1]}`;
    }
  }

  runStressTest(steps = 200): StressTestResult {
    const total = Math.min(MAX_STRESS_STEPS, Math.max(1, Math.floor(steps)));
    const urls = ['https://home.local', 'https://docs.dev', 'https://news.app', 'https://shop.demo', 'https://search.io', 'https://docs.dev/pointers', 'https://news.app/tech'];
    let passed = 0;
    let failed = 0;

    for (let i = 0; i < total; i += 1) {
      const r = Math.random();
      const pickTab = () => this.tabs[Math.floor(Math.random() * this.tabs.length)].id;
      const pickUrl = () => urls[Math.floor(Math.random() * urls.length)];
      if (r < 0.3) this.visit(pickUrl());
      else if (r < 0.45) this.back();
      else if (r < 0.58) this.forward();
      else if (r < 0.7 && this.tabs.length < 7) this.openTab(pickUrl());
      else if (r < 0.8) this.switchTab(pickTab());
      else if (r < 0.87) this.cycleNext();
      else if (r < 0.94) this.cyclePrev();
      else this.closeTab(pickTab());
      if (this.consistency.allPassed) passed += 1;
      else failed += 1;
    }
    this.lastError = null;
    return { steps: total, passed, failed };
  }

  /** Breaks one `prev` pointer on the active tab so the ConsistencyChecker catches it live. */
  simulateCorruption(): void {
    const tab = this.getActiveTab();
    const head = tab?.history.head;
    if (!tab || !head) {
      this.fail('CORRUPT', 'Unable to simulate pointer corruption: no history nodes exist.');
      return;
    }
    if (head.next) head.next.prev = null;
    else head.prev = head; // For a 1-node list, break head.prev=null invariant.
    this.fail('CORRUPT', `Simulated pointer corruption injected in ${tab.id}. Click Auto-Repair to fix.`, 'ERROR', 'CORRUPT', tab.id);
  }

  /** Repairs broken `prev` pointers and accidental cycles across every tab. */
  recover(): void {
    for (const tab of this.tabs) {
      const head = tab.history.head;
      if (!head) {
        tab.history.tail = tab.history.current = null;
        continue;
      }
      head.prev = null;
      const visited = new Set<HistoryNode>();
      let c: HistoryNode = head;
      while (c.next && !visited.has(c.next)) {
        visited.add(c);
        c.next.prev = c;
        c = c.next;
      }
      c.next = null;
      tab.history.tail = c;
      visited.add(c);
      if (!tab.history.current || !visited.has(tab.history.current)) tab.history.current = c;
    }
    this.ok('RECOVER', 'Repaired all history pointers');
  }

  reset(): void {
    this.tabs = [];
    this.closedTabs = [];
    this.cycleMode = 'SEQUENTIAL';
    this.nextTabNumber = this.nextNodeNumber = this.nextSeqNumber = 1;
    this.lastPrunedUrls = [];
    this.lastError = null;
    this.actionLog = [];
    this.isCorrupted = false;

    const first: TabRecord = {
      id: `tab-${this.nextTabNumber++}`,
      history: new HistoryList(DEFAULT_HOME_URL, PRESET_TITLES[DEFAULT_HOME_URL], this.createNodeId),
    };
    this.tabs.push(first);
    this.activeTabId = first.id;
    this.mruOrder = [first.id];
    this.consistency = checkConsistency(this.tabs, this.activeTabId, 'INIT');
  }

  clearError(): void {
    this.lastError = null;
  }
}
