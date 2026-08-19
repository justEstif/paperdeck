// Tiny HTML template helpers (template literals — no dependencies).
// Design: Vercel Geist — ink on canvas, hairline cards, mono eyebrows, pill CTAs.
import type { ReadeckBookmark } from "./readeck"
import type { HistoryEntry } from "./store"

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const hostname = (url: string) => {
  try { return new URL(url).hostname } catch { return url }
}

function layout(title: string, active: string, body: string): string {
  const nav = (href: string, label: string, key: string) =>
    `<a class="nav-link ${active === key ? "active" : ""}" href="${href}">${label}</a>`
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · paperdeck</title>
<link rel="stylesheet" href="/css/style.css">
<script src="/htmx.min.js" defer></script>
</head>
<body>
<nav class="nav">
  <a class="nav-brand" href="/">
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 1L15 15H1L8 1Z" fill="currentColor"/>
    </svg>
    paperdeck
  </a>
  <div class="nav-links">
    ${nav("/", "Queue", "queue")}
    ${nav("/history", "History", "history")}
    ${nav("/settings", "Settings", "settings")}
    <form method="post" action="/logout" class="inline"><button class="link" type="submit">Log out</button></form>
  </div>
</nav>
<main class="container">
${body}
</main>
</body>
</html>`
}

export const loginPage = (error = "") => layout("Log in", "", `
<div class="hero">
  <p class="eyebrow">Self-hosted</p>
  <h1>Readeck → Kindle</h1>
  <p>Send saved articles to your e-reader, on your schedule.</p>
</div>
<div class="card card-elevated" style="max-width:360px;margin:0 auto;">
  ${error ? `<p class="error-text">${esc(error)}</p>` : ""}
  <form method="post" action="/login">
    <label>Password <input type="password" name="password" autofocus required></label>
    <div class="actions">
      <button type="submit" class="btn-primary" style="width:100%">Log in</button>
    </div>
  </form>
</div>`)

function queueRows(bookmarks: ReadeckBookmark[]): string {
  return bookmarks
    .map(
      (b) => `
    <tr>
      <td><input type="checkbox" name="id" value="${esc(b.id)}"></td>
      <td><a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.title || b.url)}</a></td>
      <td class="muted">${esc(b.site_name || hostname(b.url))}</td>
      <td class="muted">${b.word_count ?? "—"}</td>
    </tr>`,
    )
    .join("")
}

function queueTable(bookmarks: ReadeckBookmark[]): string {
  if (bookmarks.length === 0) {
    return `<p class="muted" style="padding:24px 0;text-align:center;">Nothing unread in Readeck. Save something!</p>`
  }
  return `
  <table>
    <thead><tr><th></th><th>Title</th><th>Site</th><th>Words</th></tr></thead>
    <tbody>${queueRows(bookmarks)}</tbody>
  </table>`
}

export function queuePage(bookmarks: ReadeckBookmark[], flash = "", flashError = false): string {
  return layout(
    "Queue",
    "queue",
    `
${flash ? `<div class="flash ${flashError ? "error" : ""}">${esc(flash)}</div>` : ""}
<div class="card">
  <div class="card-head">
    <div>
      <p class="eyebrow">Unread queue</p>
      <h1 class="display">${bookmarks.length} article${bookmarks.length === 1 ? "" : "s"}</h1>
    </div>
    <form hx-post="/send" hx-target="#queue-body" hx-swap="outerHTML" hx-indicator="#spinner" hx-include="#queue-body input[name=id]">
      <button type="button" class="btn-ghost-sm" onclick="document.querySelectorAll('input[name=id]').forEach(c=>c.checked=true)">Select all</button>
      <button type="submit" class="btn-primary-sm">Send to Kindle</button>
      <span id="spinner" class="htmx-indicator">Sending…</span>
    </form>
  </div>
  <div id="queue-body">
  ${queueTable(bookmarks)}
  </div>
</div>`,
  )
}

export function queueBody(bookmarks: ReadeckBookmark[], flash = "", flashError = false): string {
  return `${flash ? `<div class="flash ${flashError ? "error" : ""}">${esc(flash)}</div>` : ""}
${queueTable(bookmarks)}`
}

export function historyPage(history: HistoryEntry[]): string {
  const rows = history
    .map(
      (h) => `
    <tr class="${h.ok ? "" : "error-row"}">
      <td>${esc(h.title)}</td>
      <td class="muted">${new Date(h.sentAt).toLocaleString()}</td>
      <td>${h.ok ? "sent" : esc(h.error ?? "failed")}</td>
    </tr>`,
    )
    .join("")
  return layout(
    "History",
    "history",
    `<div class="card">
  <div class="card-head">
    <div>
      <p class="eyebrow">Delivery log</p>
      <h1 class="display">History</h1>
    </div>
  </div>
  ${history.length === 0
    ? `<p class="muted" style="padding:24px 0;text-align:center;">Nothing sent yet.</p>`
    : `<table>
    <thead><tr><th>Title</th><th>Sent</th><th>Status</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`}
</div>`,
  )
}

export function settingsPage(s: any, saved = false, testResult = ""): string {
  return layout(
    "Settings",
    "settings",
    `<div class="card" style="max-width:560px;margin:0 auto;">
  ${saved ? `<div class="flash">Settings saved.</div>` : ""}
  ${testResult ? `<div class="flash">${esc(testResult)}</div>` : ""}
  <p class="eyebrow">Configuration</p>
  <h1 class="display" style="margin-bottom:24px;">Settings</h1>
  <form method="post" action="/settings">
    <p class="eyebrow" style="margin-top:8px;">Readeck</p>
    <label>URL <input name="readeckUrl" value="${esc(s.readeckUrl)}" placeholder="https://readeck.example.com"></label>
    <label>API token <input name="readeckToken" type="password" value="${esc(s.readeckToken)}"></label>
    <p class="eyebrow" style="margin-top:24px;">SMTP</p>
    <label>Host <input name="smtpHost" value="${esc(s.smtpHost)}" placeholder="smtp.gmail.com"></label>
    <label>Port <input name="smtpPort" type="number" value="${s.smtpPort}"></label>
    <label>User <input name="smtpUser" value="${esc(s.smtpUser)}"></label>
    <label>Password / app password <input name="smtpPass" type="password" value="${esc(s.smtpPass)}"></label>
    <p class="eyebrow" style="margin-top:24px;">Kindle</p>
    <label>Send-to-Kindle address <input name="kindleAddress" value="${esc(s.kindleAddress)}" placeholder="you_XY@kindle.com"></label>
    <p class="eyebrow" style="margin-top:24px;">Automation</p>
    <label class="check"><input type="checkbox" name="automationEnabled" ${s.automation.enabled ? "checked" : ""}> Enabled — send unread articles automatically</label>
    <label>Interval (hours) <input name="intervalHours" type="number" step="0.25" min="0.25" value="${s.automation.intervalHours}"></label>
    <label>Max articles per run <input name="maxPerRun" type="number" min="1" value="${s.automation.maxPerRun}"></label>
    <div class="actions">
      <button type="submit" class="btn-primary-sm">Save</button>
    </div>
  </form>
  <div class="actions">
    <form method="post" action="/test" class="inline">
      <button type="submit" class="btn-ghost-sm">Test connection</button>
    </form>
  </div>
</div>`,
  )
}
