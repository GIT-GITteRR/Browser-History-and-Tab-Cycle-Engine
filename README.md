# Browser History & Tab Cycle Engine

An interactive browser history visualizer, multi-tab cycle engine, and real-time pointer invariant console built with React, TypeScript, Vite, and Tailwind CSS.

- **Live Deployment:** https://browser-history-and-tab-cycle-engin.vercel.app
- **Repository:** https://github.com/GIT-GITteRR/Browser-History-and-Tab-Cycle-Engine
- **Built-In Functions & Languages PDF:** [Download Guide PDF](https://browser-history-and-tab-cycle-engin.vercel.app/Built-In-Functions-and-Languages-Guide.pdf) (`browser-engine/public/Built-In-Functions-and-Languages-Guide.pdf`)

---

## Core Features

### 1. Doubly Linked List History (`HistoryList`)
- Each open tab maintains an independent doubly linked list (`head`, `tail`, `current`) with bidirectional `prev` / `next` pointers.
- **Visit & Forward-History Pruning:** Navigating to a new URL after stepping back truncates stale forward nodes and displays the replaced URLs (`Replaced Forward History`).
- **Back / Forward / Direct Node Jump:** Step backward/forward or click any rendered node in the live linked-list diagram to jump `current` to that node.

### 2. Multi-Tab Management & Circular Cycling
- **Sequential & MRU Cycle Modes:** Switch seamlessly between tab-strip order (`SEQUENTIAL`) and most-recently-used order (`MRU`) with wrap-around `Prev` / `Next` cycling.
- **Tab Operations:** Open new tabs, duplicate any tab with cloned independent history nodes, close tabs safely (always preserving at least one active tab), and restore closed tabs from a **LIFO closed-tab stack** with their full Back/Forward chain intact.

### 3. Real-Time Consistency Verification (`ConsistencyChecker`)
Every state mutation runs **5 structural invariant checks** directly against live pointers:
1. **Active Tab Exists** (`ACTIVE_TAB_VALID`)
2. **Unique Tab IDs** (`UNIQUE_TAB_IDS`)
3. **No History Cycles** (`NO_CYCLES`)
4. **Pointer Symmetry** (`POINTER_SYMMETRY` — `head.prev === null`, `tail.next === null`, matching `node.next.prev === node`)
5. **Current & Tail Valid** (`CURRENT_AND_TAIL_VALID` — `current` and `tail` reachable from `head`, and `current === tail` immediately after `VISIT`)

Includes interactive **200-Step Stress Test**, **Simulate Pointer Bug**, and **Auto-Repair** controls, plus a filterable **Action Log** (`All`, `OK`, `Blocked`, `Error`).

### 4. Interactive Browser Viewport & Live Search
- **Built-in Demo Sites:** `home.local`, `docs.dev`, `news.app`, `shop.demo`, `search.io`
- **Live Search Bar:** Search topics directly from the address bar via **Wikipedia** or **DuckDuckGo Lite**
- **Native Viewers:** Built-in `WikipediaView` explorer, responsive `YouTubeView` embed player, and automatic **Reader Mode** (`r.jina.ai`) with clickable extracted links and a floating window launcher
- **Security & Input Guards:** Rejects `javascript:` / non-HTTP(S) schemes, URLs with embedded credentials (`user:pass@`), URLs over 2,048 chars, private/local Reader Mode forwarding, prototype-pollution keys (`__proto__`, `constructor`, `prototype`) in JSON imports, and scripts exceeding 500 lines

### 5. Batch Script Runner & Session Portability
- Execute multi-line command scripts (`VISIT <url>`, `BACK`, `FORWARD`, `OPEN [url]`, `SWITCH <id>`, `NEXT`, `PREV`, `CLOSE <id>`)
- **Export / Import JSON:** Download `browser-session.json` or paste/upload up to 1 MB JSON snapshots with full schema and pointer validation

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt + Left` | Back in active tab |
| `Alt + Right` | Forward in active tab |
| `Alt + [` | Cycle to previous tab (`Sequential` or `MRU`) |
| `Alt + ]` | Cycle to next tab (`Sequential` or `MRU`) |
| `Alt + Shift + T` | Reopen most recently closed tab |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Testing & Quality:** Vitest (12 engine & security test suites), `tsc`, `oxlint`
- **Hosting:** Vercel (`vercel.json` configured at repository root)

---

## Project Structure

```text
├── vercel.json
└── browser-engine/
    ├── package.json
    ├── index.html
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── types/contracts.ts
        ├── engine/
        │   ├── HistoryList.ts
        │   ├── ConsistencyChecker.ts
        │   ├── BrowserEngine.ts
        │   └── __tests__/BrowserEngine.test.ts
        └── components/
            ├── browser/
            │   ├── BrowserPanel.tsx
            │   ├── MockPage.tsx
            │   ├── LiveSearchView.tsx
            │   ├── WikipediaView.tsx
            │   ├── YouTubeView.tsx
            │   └── siteRouting.ts
            └── inspector/
                ├── HistoryChain.tsx
                └── DiagnosticConsole.tsx
```

---

## Local Development

```bash
cd browser-engine
npm install
npm run dev
```

### Verification Commands

```bash
cd browser-engine
npm run typecheck   # TypeScript strict check
npm test            # Vitest unit tests (12 tests)
npm run build       # Production Vite bundle -> dist/
npm run lint        # oxlint static analysis
```
