import type { HistoryNodeView } from '../types/contracts';

/** Doubly linked list node representing one visited page in a tab. */
export class HistoryNode {
  id: string;
  url: string;
  title: string;
  prev: HistoryNode | null;
  next: HistoryNode | null;

  constructor(id: string, url: string, title: string) {
    this.id = id;
    this.url = url;
    this.title = title;
    this.prev = null;
    this.next = null;
  }
}

/** Doubly linked list holding backward/forward history for a single tab. */
export class HistoryList {
  head: HistoryNode | null;
  tail: HistoryNode | null;
  current: HistoryNode | null;
  private createNodeId: () => string;

  constructor(initialUrl: string, initialTitle: string, createNodeId: () => string) {
    this.createNodeId = createNodeId;
    const first = new HistoryNode(createNodeId(), initialUrl, initialTitle);
    this.head = first;
    this.tail = first;
    this.current = first;
  }

  /** Rebuilds a HistoryList from ordered entries and sets `current` by index. */
  static fromNodes(
    entries: Array<{ url: string; title: string }>,
    currentIndex: number,
    createNodeId: () => string,
  ): HistoryList {
    const items = entries.length > 0 ? entries : [{ url: 'https://home.local', title: 'Home' }];
    const list = new HistoryList(items[0].url, items[0].title, createNodeId);
    let target = list.head;

    for (let i = 1; i < items.length; i += 1) {
      const node = new HistoryNode(createNodeId(), items[i].url, items[i].title);
      if (list.tail) {
        node.prev = list.tail;
        list.tail.next = node;
      }
      list.tail = node;
      if (i === currentIndex) target = node;
    }

    list.current = target;
    return list;
  }

  /** Visits a new page, severing and returning any forward URLs after `current`. */
  visit(url: string, title: string): string[] {
    const node = new HistoryNode(this.createNodeId(), url, title);
    if (!this.current) {
      this.head = this.tail = this.current = node;
      return [];
    }

    const pruned: string[] = [];
    const seen = new Set<HistoryNode>();
    let cursor = this.current.next;
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      pruned.push(cursor.url);
      const next = cursor.next;
      cursor.prev = null; // Clear back-pointer on severed nodes.
      cursor = next;
    }

    // Cut old forward branch before linking the new node as current & tail.
    this.current.next = null;
    node.prev = this.current;
    this.current.next = node;
    this.current = this.tail = node;
    return pruned;
  }

  back(): boolean {
    if (!this.current?.prev) return false;
    this.current = this.current.prev;
    return true;
  }

  forward(): boolean {
    if (!this.current?.next) return false;
    this.current = this.current.next;
    return true;
  }

  /** Moves `current` directly to the node matching `nodeId`, if reachable from `head`. */
  jumpToNode(nodeId: string): boolean {
    const visited = new Set<HistoryNode>();
    for (let c = this.head; c && !visited.has(c); c = c.next) {
      visited.add(c);
      if (c.id === nodeId) {
        this.current = c;
        return true;
      }
    }
    return false;
  }

  /** Deep-copies all nodes with fresh IDs while preserving links and `current` position. */
  clone(createNodeId: () => string = this.createNodeId): HistoryList {
    const entries: Array<{ url: string; title: string }> = [];
    const visited = new Set<HistoryNode>();
    let currentIndex = 0;

    for (let c = this.head, idx = 0; c && !visited.has(c); c = c.next, idx += 1) {
      visited.add(c);
      entries.push({ url: c.url, title: c.title });
      if (c === this.current) currentIndex = idx;
    }
    return HistoryList.fromNodes(entries, currentIndex, createNodeId);
  }

  /** Serializes nodes from `head`, guarding against cycles via a visited Set. */
  toArray(): HistoryNodeView[] {
    const out: HistoryNodeView[] = [];
    const visited = new Set<HistoryNode>();
    for (let c = this.head; c && !visited.has(c); c = c.next) {
      visited.add(c);
      out.push({
        id: c.id,
        url: c.url,
        title: c.title,
        prevId: c.prev?.id ?? null,
        nextId: c.next?.id ?? null,
      });
    }
    return out;
  }
}
