import { describe, expect, it } from 'vitest';
import {
  extractYouTubeVideoId,
  isPrivateOrLocalUrl,
  isWikipediaOrWikimediaUrl,
  isYouTubeUrl,
} from '../../components/browser/siteRouting';
import { BrowserEngine } from '../BrowserEngine';

const urls = (tab: { nodes: Array<{ url: string }> }) => tab.nodes.map((n) => n.url);

describe('BrowserEngine', () => {
  it('visits pages and navigates back and forward accurately', () => {
    const engine = new BrowserEngine();
    expect(engine.getSnapshot().tabs[0].activeUrl).toBe('https://home.local');
    expect(engine.visit('docs.dev')).toBe(true);
    expect(engine.visit('https://news.app')).toBe(true);

    let snap = engine.getSnapshot();
    expect(snap.tabs[0].activeUrl).toBe('https://news.app');
    expect(urls(snap.tabs[0])).toEqual(['https://home.local', 'https://docs.dev', 'https://news.app']);
    expect(snap.consistency.allPassed).toBe(true);

    expect(engine.back()).toBe(true);
    snap = engine.getSnapshot();
    expect(snap.tabs[0].activeUrl).toBe('https://docs.dev');
    expect(snap.tabs[0].canBack).toBe(true);
    expect(snap.tabs[0].canForward).toBe(true);

    expect(engine.forward()).toBe(true);
    snap = engine.getSnapshot();
    expect(snap.tabs[0].activeUrl).toBe('https://news.app');
    expect(snap.tabs[0].canForward).toBe(false);
    expect(snap.consistency.allPassed).toBe(true);
  });

  it('replaces old forward history when visiting a new page after going back', () => {
    const engine = new BrowserEngine();
    engine.visit('docs.dev');
    engine.visit('news.app');
    engine.visit('shop.demo');

    expect(engine.back()).toBe(true);
    expect(engine.back()).toBe(true);
    expect(engine.getSnapshot().tabs[0].activeUrl).toBe('https://docs.dev');
    expect(engine.visit('search.io')).toBe(true);

    const snap = engine.getSnapshot();
    expect(snap.lastPrunedUrls).toEqual(['https://news.app', 'https://shop.demo']);
    expect(urls(snap.tabs[0])).toEqual(['https://home.local', 'https://docs.dev', 'https://search.io']);
    expect(snap.tabs[0].canForward).toBe(false);
    expect(snap.consistency.allPassed).toBe(true);
  });

  it('opens, switches, cycles with wrap-around, and closes tabs safely', () => {
    const engine = new BrowserEngine();
    expect(engine.openTab('docs.dev')).toBe(true);
    expect(engine.openTab('news.app')).toBe(true);

    let snap = engine.getSnapshot();
    expect(snap.tabs.map((t) => t.id)).toEqual(['tab-1', 'tab-2', 'tab-3']);
    expect(snap.activeTabId).toBe('tab-3');

    expect(engine.cycleNext()).toBe(true);
    expect(engine.getSnapshot().activeTabId).toBe('tab-1');
    expect(engine.cyclePrev()).toBe(true);
    expect(engine.getSnapshot().activeTabId).toBe('tab-3');

    expect(engine.switchTab('tab-2')).toBe(true);
    expect(engine.getSnapshot().activeTabId).toBe('tab-2');
    expect(engine.closeTab('tab-2')).toBe(true);

    snap = engine.getSnapshot();
    expect(snap.tabs.map((t) => t.id)).toEqual(['tab-1', 'tab-3']);
    expect(snap.activeTabId).toBe('tab-1');
    expect(snap.consistency.allPassed).toBe(true);
  });

  it('handles error edge cases gracefully without crashing', () => {
    const engine = new BrowserEngine();
    expect(engine.visit('   ')).toBe(false);
    expect(engine.getSnapshot().lastError).toBeTruthy();
    expect(engine.visit('bad url.com')).toBe(false);
    expect(engine.getSnapshot().lastError).toContain('spaces');
    expect(engine.visit('notadomain')).toBe(false);
    expect(engine.getSnapshot().lastError).toBeTruthy();

    expect(engine.back()).toBe(false);
    expect(engine.getSnapshot().actionLog.at(-1)?.status).toBe('BLOCKED');
    expect(engine.forward()).toBe(false);
    expect(engine.getSnapshot().actionLog.at(-1)?.status).toBe('BLOCKED');

    expect(engine.closeTab('tab-1')).toBe(false);
    expect(engine.getSnapshot().lastError).toContain('last remaining tab');
    expect(engine.switchTab('tab-999')).toBe(false);
    expect(engine.getSnapshot().actionLog.at(-1)?.status).toBe('ERROR');

    engine.runCommandScript('VISIT docs.dev\nUNKNOWN_CMD\nBACK');
    const snap = engine.getSnapshot();
    expect(snap.actionLog.some((i) => i.status === 'ERROR')).toBe(true);
    expect(snap.consistency.allPassed).toBe(true);
  });

  it('detects pointer corruption and restores consistency via recover()', () => {
    const engine = new BrowserEngine();
    engine.visit('docs.dev');
    engine.simulateCorruption();
    expect(engine.getSnapshot().isCorrupted).toBe(true);
    expect(engine.getSnapshot().consistency.allPassed).toBe(false);
    engine.recover();
    expect(engine.getSnapshot().isCorrupted).toBe(false);
    expect(engine.getSnapshot().consistency.allPassed).toBe(true);

    engine.reset();
    engine.simulateCorruption();
    expect(engine.getSnapshot().consistency.allPassed).toBe(false);
    engine.recover();
    expect(engine.getSnapshot().consistency.allPassed).toBe(true);
  });

  it('passes 200/200 consistency checks during the stress test', () => {
    const engine = new BrowserEngine();
    const res = engine.runStressTest(200);
    expect(res.steps).toBe(200);
    expect(res.passed).toBe(200);
    expect(res.failed).toBe(0);
    expect(engine.getSnapshot().consistency.allPassed).toBe(true);
  });

  it('executes the default batch command script and clears errors cleanly', () => {
    const engine = new BrowserEngine();
    engine.runCommandScript('VISIT docs.dev\nVISIT news.app\nBACK\nVISIT shop.demo\nOPEN\nNEXT');

    let snap = engine.getSnapshot();
    expect(snap.tabs.map((t) => t.id)).toEqual(['tab-1', 'tab-2']);
    expect(snap.activeTabId).toBe('tab-1');
    expect(urls(snap.tabs[0])).toEqual(['https://home.local', 'https://docs.dev', 'https://shop.demo']);
    expect(snap.consistency.allPassed).toBe(true);

    expect(engine.closeTab('tab-1')).toBe(true);
    expect(engine.getSnapshot().activeTabId).toBe('tab-2');
    expect(engine.visit('')).toBe(false);
    expect(engine.getSnapshot().lastError).toBeTruthy();
    engine.clearError();
    snap = engine.getSnapshot();
    expect(snap.lastError).toBeNull();
    expect(snap.consistency.allPassed).toBe(true);
  });

  it('reopens closed tabs from the LIFO stack with Back/Forward history intact', () => {
    const engine = new BrowserEngine();
    expect(engine.reopenClosedTab()).toBe(false);
    expect(engine.getSnapshot().actionLog.at(-1)?.status).toBe('BLOCKED');

    engine.openTab('docs.dev');
    engine.visit('news.app');
    engine.visit('shop.demo');
    engine.back();
    expect(engine.closeTab('tab-2')).toBe(true);
    expect(engine.getSnapshot().closedTabCount).toBe(1);

    expect(engine.reopenClosedTab()).toBe(true);
    const snap = engine.getSnapshot();
    expect(snap.closedTabCount).toBe(0);
    const reopened = snap.tabs.find((t) => t.id === snap.activeTabId)!;
    expect(reopened.activeUrl).toBe('https://news.app');
    expect(reopened.canBack).toBe(true);
    expect(reopened.canForward).toBe(true);
    expect(urls(reopened)).toEqual(['https://docs.dev', 'https://news.app', 'https://shop.demo']);
    expect(snap.consistency.allPassed).toBe(true);
  });

  it('switches between SEQUENTIAL and MRU tab cycle modes cleanly', () => {
    const engine = new BrowserEngine();
    engine.openTab('docs.dev');
    engine.openTab('news.app');
    engine.switchTab('tab-1');

    expect(engine.getSnapshot().cycleMode).toBe('SEQUENTIAL');
    expect(engine.getSnapshot().mruOrder).toEqual(['tab-1', 'tab-3', 'tab-2']);
    expect(engine.cycleNext()).toBe(true);
    expect(engine.getSnapshot().activeTabId).toBe('tab-2');

    engine.switchTab('tab-1');
    engine.setCycleMode('MRU');
    expect(engine.cycleNext()).toBe(true);
    expect(engine.getSnapshot().activeTabId).toBe('tab-3');
    expect(engine.cycleNext()).toBe(true);
    expect(engine.getSnapshot().activeTabId).toBe('tab-2');
    expect(engine.cycleNext()).toBe(true);
    expect(engine.getSnapshot().activeTabId).toBe('tab-1');
    expect(engine.cyclePrev()).toBe(true);
    expect(engine.getSnapshot().activeTabId).toBe('tab-2');
    expect(engine.getSnapshot().consistency.allPassed).toBe(true);
  });

  it('duplicates a tab with independent pointers and supports jumping directly to nodes', () => {
    const engine = new BrowserEngine();
    engine.visit('docs.dev');
    engine.visit('news.app');
    engine.back();

    expect(engine.duplicateTab('tab-1')).toBe(true);
    let snap = engine.getSnapshot();
    expect(snap.tabs.length).toBe(2);
    expect(snap.activeTabId).toBe('tab-2');

    expect(engine.visit('search.io')).toBe(true);
    snap = engine.getSnapshot();
    expect(urls(snap.tabs[0])).toEqual(['https://home.local', 'https://docs.dev', 'https://news.app']);
    expect(urls(snap.tabs[1])).toEqual(['https://home.local', 'https://docs.dev', 'https://search.io']);

    expect(engine.jumpToNode(snap.tabs[1].nodes[0].id)).toBe(true);
    expect(engine.getSnapshot().tabs[1].activeUrl).toBe('https://home.local');
    expect(engine.jumpToNode('nonexistent')).toBe(false);
    expect(engine.getSnapshot().consistency.allPassed).toBe(true);
  });

  it('exports and imports session JSON and rejects malformed JSON safely', () => {
    const engine = new BrowserEngine();
    engine.visit('docs.dev');
    engine.openTab('news.app');
    engine.setCycleMode('MRU');
    const exported = engine.exportJson();

    expect(engine.importJson('{not valid json')).toBe(false);
    expect(engine.getSnapshot().actionLog.at(-1)?.status).toBe('ERROR');
    expect(engine.getSnapshot().lastError).toContain('Import failed');
    expect(engine.getSnapshot().tabs.length).toBe(2);

    expect(engine.importJson('{"tabs": []}')).toBe(false);
    expect(engine.getSnapshot().actionLog.at(-1)?.status).toBe('ERROR');

    engine.reset();
    expect(engine.getSnapshot().tabs.length).toBe(1);
    expect(engine.importJson(exported)).toBe(true);

    const restored = engine.getSnapshot();
    expect(restored.tabs.length).toBe(2);
    expect(restored.cycleMode).toBe('MRU');
    expect(restored.activeTabId).toBe('tab-2');
    expect(urls(restored.tabs[0])).toEqual(['https://home.local', 'https://docs.dev']);
    expect(restored.consistency.allPassed).toBe(true);
  });

  it('opens spotify, wikipedia, youtube, and enforces security & corruption-recovery guards', () => {
    const engine = new BrowserEngine();
    expect(engine.visit('spotify.com')).toBe(true);
    expect(engine.getSnapshot().tabs[0].activeUrl).toBe('https://spotify.com');
    expect(engine.visit('open.spotify.com')).toBe(true);
    expect(engine.getSnapshot().tabs[0].activeUrl).toBe('https://open.spotify.com');

    expect(engine.visit('en.wikipedia.org/wiki/Special:UserLogin')).toBe(true);
    expect(isWikipediaOrWikimediaUrl(engine.getSnapshot().tabs[0].activeUrl)).toBe(true);

    expect(engine.visit('https://youtu.be/njTh_OwMljA?si=abc')).toBe(true);
    expect(isYouTubeUrl(engine.getSnapshot().tabs[0].activeUrl)).toBe(true);
    expect(extractYouTubeVideoId(engine.getSnapshot().tabs[0].activeUrl)).toBe('njTh_OwMljA');

    expect(engine.visit('javascript:alert(1)')).toBe(false);
    expect(engine.visit('https://user:pass@evil.com')).toBe(false);
    expect(engine.visit(`https://example.com/${'a'.repeat(2500)}`)).toBe(false);
    expect(isPrivateOrLocalUrl('http://127.0.0.1:8080')).toBe(true);
    expect(isPrivateOrLocalUrl('https://open.spotify.com')).toBe(false);

    expect(engine.importJson('{"tabs":[{"id":"__proto__","nodes":[{"url":"https://home.local"}]}]}')).toBe(false);
    expect(engine.importJson('{"tabs":[{"id":"tab<script>","nodes":[{"url":"https://home.local"}]}]}')).toBe(false);

    engine.runCommandScript(Array.from({ length: 550 }, () => 'NEXT').join('\n'));
    expect(engine.getSnapshot().lastError).toContain('500-line limit');

    engine.reset();
    engine.openTab('docs.dev');
    engine.switchTab('tab-1');
    engine.simulateCorruption();
    expect(engine.getSnapshot().isCorrupted).toBe(true);
    expect(engine.closeTab('tab-1')).toBe(true);
    expect(engine.getSnapshot().consistency.allPassed).toBe(true);
    expect(engine.getSnapshot().isCorrupted).toBe(false);
  });
});
