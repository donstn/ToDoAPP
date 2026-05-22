# CLAUDE.md

Guidance for Claude when working on this repository.

## Stack constraint (hard rule)

This project uses **only** the following stack. Everything must be written from scratch.

- **HTML** (vanilla, no templating language, no JSX)
- **CSS** (vanilla, no preprocessors like Sass/Less, no Tailwind/Bootstrap/utility frameworks)
- **JavaScript** (vanilla ES, browser globals only)
- **localStorage** for persistence
- **GitHub Pages** as the deployment target (static hosting; no build step)

### Do NOT add

- No npm / package.json / node_modules / build tooling (no Vite, Webpack, Parcel, esbuild, Rollup, etc.)
- No frameworks or component libraries (no React, Vue, Svelte, Angular, Alpine, htmx, Lit, etc.)
- No CSS frameworks or icon fonts (no Tailwind, Bootstrap, Bulma, Font Awesome, Material Icons, etc.)
- No CDN `<script>` or `<link>` tags pointing to third-party hosts (no jQuery, Lodash, date-fns, Day.js, etc.)
- No Google Fonts or any remote `@font-face` / `@import`
- No `import` / `require` of third-party modules in `app.js`
- No service workers, no WebAssembly modules, no external fetch to APIs
- No backend / server code

If a feature seems to need a library, write it from scratch using browser built-ins (DOM APIs, `FileReader`, `Blob`, `URL.createObjectURL`, `Intl.DateTimeFormat`, etc.).

### Allowed browser built-ins

These are part of the platform and fine to use:
- DOM APIs, `addEventListener`, `querySelector`
- `localStorage` (storage key: `todo.tasks.v1`)
- `FileReader`, `Blob`, `URL.createObjectURL` (for import/export)
- `Intl.DateTimeFormat` via `Date.prototype.toLocaleDateString` (for date formatting)
- `JSON.parse` / `JSON.stringify`
- Unicode glyphs in text content (`✕`, `↑`, `↓`, etc.) — these are characters, not assets

## Project structure

Files in the repo root:

- `index.html` — markup, references `styles.css` and `app.js` only
- `styles.css` — royal purple theme, fluid responsive (works 320px → 1920px+)
- `app.js` — all logic; renders into `#task-list`, uses event delegation
- `.gitignore` — keeps OS junk, editor configs, secrets, accidental Node artifacts, and user-exported `todo-export-*.json` files out of version control
- `CLAUDE.md` — this file

## Gitignore discipline

Before finishing **any task that adds or changes files**, check whether the change introduces new artifact patterns that should be ignored. Common categories worth thinking about each time:

- Build outputs / generated files (none expected here — see stack constraint, but check anyway)
- User-generated data the app writes to disk (e.g., new export filenames if the export format changes)
- New editor / tool configs the user's setup might drop in (`.vscode/`, `.idea/`, debug logs)
- Secrets — any new config that could hold tokens or API keys
- OS junk patterns not yet covered

If a new pattern fits, update `.gitignore` in the same commit. Don't rely on the user to remember.

If you're not sure whether a file should be tracked, ask before staging it — once committed and pushed, removing it from git history is painful.

## Architecture notes

- Single in-memory `tasks` array is the source of truth; `saveTasks()` mirrors it to localStorage on every mutation.
- `render()` rebuilds the full task list each time — simple, predictable. Per-task UI flags (`uiState[id]`) track ephemeral states (whether the description/subtask/deadline editors are open). UI flags are NOT persisted.
- Event handling uses delegation on `#task-list` — one `click` / `submit` / `input` / `focusout` / `change` listener at the list level dispatches to the right action based on the target's class.
- Modal (`#modal-backdrop`) is generic and content-driven via `openModal({title, body, cancelText, secondaryText, confirmText, onConfirm, ...})`. Supports 1–3 buttons. Esc and backdrop-click dismiss.

## Data model

```js
{
  id: string,            // base36 timestamp + random suffix
  text: string,
  done: boolean,
  description: string,   // "" when none
  subtasks: [{id, text, done}],
  createdAt: number,     // Date.now() at creation
  deadline: string|null  // "YYYY-MM-DD" or null
}
```

Migration: `loadTasks()` defensively sanitizes every loaded task, filling missing fields with safe defaults. Old data without `createdAt` / `description` / `subtasks` / `deadline` still loads correctly.

Export envelope (for portability):

```json
{
  "format": "todo.tasks.v1",
  "exportedAt": "<ISO timestamp>",
  "tasks": [ ... ]
}
```

Import accepts both this envelope and a bare array.

## Deployment

Static hosting on GitHub Pages — push the three files to a repo, enable Pages on the branch, the site is live. No build step, no CI, no configuration files needed.
