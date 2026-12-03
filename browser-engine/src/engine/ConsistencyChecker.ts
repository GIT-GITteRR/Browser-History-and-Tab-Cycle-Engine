import type { ConsistencyReport, ConsistencyRuleResult } from '../types/contracts';
import { HistoryList, HistoryNode } from './HistoryList';

export interface TabRecord {
  id: string;
  history: HistoryList;
}

const makeRule = (id: string, name: string, passed: boolean, message: string): ConsistencyRuleResult => ({
  id,
  name,
  passed,
  message,
});

/** Runs 5 structural invariant checks directly against live HistoryList pointers. */
export function checkConsistency(tabs: TabRecord[], activeTabId: string, lastAction: string): ConsistencyReport {
  const rules = [
    checkActiveTabValid(tabs, activeTabId),
    checkUniqueTabIds(tabs),
    checkNoCycles(tabs),
    checkPointerSymmetry(tabs),
    checkCurrentAndTailValid(tabs, activeTabId, lastAction),
  ];
  return { allPassed: rules.every((r) => r.passed), checkedAt: Date.now(), rules };
}

function checkActiveTabValid(tabs: TabRecord[], activeTabId: string): ConsistencyRuleResult {
  const passed = tabs.length > 0 && tabs.some((t) => t.id === activeTabId);
  return makeRule(
    'ACTIVE_TAB_VALID',
    'Active Tab Exists',
    passed,
    passed
      ? `Active tab "${activeTabId}" is present among ${tabs.length} open tab(s).`
      : `Active tab "${activeTabId}" is missing from the tab list.`,
  );
}

function checkUniqueTabIds(tabs: TabRecord[]): ConsistencyRuleResult {
  const seen = new Set<string>();
  const dupes = tabs.filter((t) => (seen.has(t.id) ? true : (seen.add(t.id), false))).map((t) => t.id);
  const passed = dupes.length === 0;
  return makeRule(
    'UNIQUE_TAB_IDS',
    'Unique Tab IDs',
    passed,
    passed ? `All ${tabs.length} tab ID(s) are unique.` : `Duplicate tab ID(s): ${dupes.join(', ')}.`,
  );
}

function checkNoCycles(tabs: TabRecord[]): ConsistencyRuleResult {
  for (const tab of tabs) {
    const visited = new Set<HistoryNode>();
    for (let c = tab.history.head; c; c = c.next) {
      if (visited.has(c)) {
        return makeRule('NO_CYCLES', 'No History Cycles', false, `Cycle in ${tab.id} at "${c.id}" (${c.url}).`);
      }
      visited.add(c);
    }
  }
  return makeRule('NO_CYCLES', 'No History Cycles', true, 'Every tab history chain terminates cleanly with no cycles.');
}

function checkPointerSymmetry(tabs: TabRecord[]): ConsistencyRuleResult {
  for (const tab of tabs) {
    const { head, tail } = tab.history;
    if (!head || !tail) {
      if (head !== tail) {
        return makeRule('POINTER_SYMMETRY', 'Pointer Symmetry', false, `Tab ${tab.id} has mismatched head/tail null state.`);
      }
      continue;
    }
    if (head.prev !== null) {
      return makeRule('POINTER_SYMMETRY', 'Pointer Symmetry', false, `Tab ${tab.id} head "${head.id}" has non-null prev.`);
    }
    if (tail.next !== null) {
      return makeRule('POINTER_SYMMETRY', 'Pointer Symmetry', false, `Tab ${tab.id} tail "${tail.id}" has non-null next.`);
    }

    const visited = new Set<HistoryNode>();
    let last: HistoryNode = head;
    for (let c: HistoryNode | null = head; c && !visited.has(c); c = c.next) {
      visited.add(c);
      last = c;
      if (c.next && c.next.prev !== c) {
        return makeRule(
          'POINTER_SYMMETRY',
          'Pointer Symmetry',
          false,
          `Broken prev pointer in ${tab.id}: "${c.next.id}".prev does not point back to "${c.id}".`,
        );
      }
    }
    if (last !== tail) {
      return makeRule('POINTER_SYMMETRY', 'Pointer Symmetry', false, `Tab ${tab.id} tail does not match last reachable node.`);
    }
  }
  return makeRule(
    'POINTER_SYMMETRY',
    'Pointer Symmetry',
    true,
    'All prev/next links, head.prev=null, and tail.next=null match across every tab.',
  );
}

function checkCurrentAndTailValid(tabs: TabRecord[], activeTabId: string, lastAction: string): ConsistencyRuleResult {
  for (const tab of tabs) {
    const { head, tail, current } = tab.history;
    if (!head || !current) {
      return makeRule('CURRENT_AND_TAIL_VALID', 'Current & Tail Valid', false, `Tab ${tab.id} is missing head or current.`);
    }

    const visited = new Set<HistoryNode>();
    for (let c: HistoryNode | null = head; c && !visited.has(c); c = c.next) visited.add(c);

    if (!visited.has(current) || !tail || !visited.has(tail)) {
      return makeRule('CURRENT_AND_TAIL_VALID', 'Current & Tail Valid', false, `Tab ${tab.id} has unreachable current or tail.`);
    }
    if (lastAction === 'VISIT' && tab.id === activeTabId && (current !== tail || current.next !== null)) {
      return makeRule(
        'CURRENT_AND_TAIL_VALID',
        'Current & Tail Valid',
        false,
        `After VISIT on ${tab.id}, current must equal tail with current.next === null.`,
      );
    }
  }
  return makeRule(
    'CURRENT_AND_TAIL_VALID',
    'Current & Tail Valid',
    true,
    lastAction === 'VISIT'
      ? 'Current is reachable and equals tail after VISIT (forward history properly truncated).'
      : 'Current and tail nodes are reachable from head in every tab.',
  );
}
