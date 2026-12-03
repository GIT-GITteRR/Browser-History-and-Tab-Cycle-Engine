export type CycleMode = 'SEQUENTIAL' | 'MRU';

export interface HistoryNodeView {
  id: string;
  url: string;
  title: string;
  prevId: string | null;
  nextId: string | null;
}

export interface TabView {
  id: string;
  title: string;
  activeUrl: string;
  nodes: HistoryNodeView[];
  headId: string | null;
  tailId: string | null;
  currentId: string | null;
  canBack: boolean;
  canForward: boolean;
}

export interface ConsistencyRuleResult {
  id: string;
  name: string;
  passed: boolean;
  message: string;
}

export interface ConsistencyReport {
  allPassed: boolean;
  checkedAt: number;
  rules: ConsistencyRuleResult[];
}

export interface ActionLogItem {
  seq: number;
  time: string;
  action: string;
  tabId: string | null;
  detail: string;
  status: 'OK' | 'BLOCKED' | 'ERROR';
  prunedUrls: string[];
  consistent: boolean;
}

export interface StressTestResult {
  steps: number;
  passed: number;
  failed: number;
}

export interface EngineSnapshot {
  tabs: TabView[];
  activeTabId: string;
  closedTabCount: number;
  cycleMode: CycleMode;
  mruOrder: string[];
  lastPrunedUrls: string[];
  lastError: string | null;
  actionLog: ActionLogItem[];
  consistency: ConsistencyReport;
  isCorrupted: boolean;
}

export interface IBrowserEngine {
  getSnapshot(): EngineSnapshot;
  visit(url: string, title?: string): boolean;
  back(): boolean;
  forward(): boolean;
  openTab(url?: string): boolean;
  closeTab(tabId: string): boolean;
  reopenClosedTab(): boolean;
  duplicateTab(tabId: string): boolean;
  switchTab(tabId: string): boolean;
  cycleNext(): boolean;
  cyclePrev(): boolean;
  setCycleMode(mode: CycleMode): void;
  jumpToNode(nodeId: string): boolean;
  exportJson(): string;
  importJson(rawJson: string): boolean;
  runCommandScript(text: string): void;
  runStressTest(steps?: number): StressTestResult;
  simulateCorruption(): void;
  recover(): void;
  reset(): void;
  clearError(): void;
}
