import { Store, DEFAULT_SETTINGS } from "./store"
import { Readeck, type ReadeckBookmark } from "./readeck"
import { sendSelected } from "./sender"
import { startAutomation } from "./automation"
import { loginPage, queuePage, queueBody, historyPage, settingsPage, sendPage } from "./templates"
import { createHash, randomBytes } from "node:crypto"
import { readFileSync } from "node:fs"

const PORT = Number(process.env.PORT || 3000)
const DATA_DIR = process.env.DATA_DIR || "./data"
const PASSWORD = process.env.PAPERDECK_PASSWORD || ""
const SESSION_TTL = 7 * 24 * 3600 * 1000

if (!PASSWORD) {
  console.error("Set PAPERDECK_PASSWORD env var")
  process.exit(1)
}

const store = new Store(`${DATA_DIR}/state.json`)

// --- sessions (in-memory; cookie holds a random token) ---
const sessions = new Map<string, number>()
const cookie = (req: Request): string =>
  req.headers.get("cookie")?.split(";").map((c) => c.trim()).find((c) => c.startsWith("pd_session="))?.slice(11) ?? ""
const authed = (req: Request) => {
  const t = cookie(req)
  const exp = sessions.get(t)
  if (exp && exp > Date.now()) return true
  sessions.delete(t)
  return false
}
const newSession = (): string => {
  const t = randomBytes(24).toString("hex")
  sessions.set(t, Date.now() + SESSION_TTL)
  return t
}

const PASS_HASH = createHash("sha256").update(PASSWORD).digest("hex")
const checkPassword = (pw: string) =>
  createHash("sha256").update(pw).digest("hex") === PASS_HASH

// --- helpers ---
const body = async (req: Request): Promise<Record<string, string>> => {
  const form = await req.formData()
  const out: Record<string, string> = {}
  form.forEach((v, k) => {
    if (k === "id") return
    out[k] = String(v)
  })
  // collect multi-select ids
  const ids = form.getAll("id").map(String)
  if (ids.length) out._ids = JSON.stringify(ids)
  return out
}
const ids = (b: Record<string, string>): string[] => {
  try { return JSON.parse(b._ids ?? "[]") } catch { return [] }
}
const redirect = (to: string) => new Response(null, { status: 302, headers: { Location: to } })


const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url)
    const path = url.pathname

    // static
    if (path === "/css/style.css") {
      return new Response(readFileSync("public/style.css"), { headers: { "Content-Type": "text/css" } })
    }
    if (path === "/htmx.min.js") {
      return new Response(readFileSync("public/htmx.min.js"), { headers: { "Content-Type": "text/javascript" } })
    }
    if (path === "/healthz") return new Response("ok")

    // login
    if (path === "/login" && req.method === "GET") {
      return new Response(loginPage(), { headers: { "Content-Type": "text/html" } })
    }
    if (path === "/login" && req.method === "POST") {
      const b = await body(req)
      if (b.password && checkPassword(b.password)) {
        return new Response(null, {
          status: 302,
          headers: {
            Location: "/",
            "Set-Cookie": `pd_session=${newSession()}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL / 1000}`,
          },
        })
      }
      return new Response(loginPage("Wrong password"), { headers: { "Content-Type": "text/html" } })
    }
    if (path === "/logout" && req.method === "POST") {
      sessions.delete(cookie(req))
      return redirect("/login")
    }

    if (!authed(req)) return redirect("/login")

    // queue
    if (path === "/" && req.method === "GET") {
      const s = store.settings
      const readeck = new Readeck(s.readeckUrl, s.readeckToken)
      let bookmarks: ReadeckBookmark[] = []
      let err = ""
      try { bookmarks = await readeck.listUnarchived() } catch { err = "Cannot reach Readeck — check settings." }
      return new Response(queuePage(bookmarks, err), { headers: { "Content-Type": "text/html" } })
    }

    // send (HTMX)
    if (path === "/send" && req.method === "POST") {
      const b = await body(req)
      const selected = ids(b)
      if (selected.length === 0) {
        const s = store.settings
        const readeck = new Readeck(s.readeckUrl, s.readeckToken)
        let bookmarks: ReadeckBookmark[] = []
        try { bookmarks = await readeck.listUnarchived() } catch {}
        return new Response(queueBody(bookmarks, "Select at least one article.", true), {
          headers: { "Content-Type": "text/html" },
        })
      }
      const result = await sendSelected(store, selected)
      const s = store.settings
      const readeck = new Readeck(s.readeckUrl, s.readeckToken)
      let bookmarks: ReadeckBookmark[] = []
      try { bookmarks = await readeck.listUnarchived() } catch {}
      const flashError = !result.ok
      const flash = result.ok
        ? `Sent ${result.sent} article${result.sent > 1 ? "s" : ""} to Kindle.`
        : `Send failed: ${result.errors.join("; ")}`
      return new Response(queueBody(bookmarks, flash, flashError), { headers: { "Content-Type": "text/html" } })
    }

    // send files (manual)
    if (path === "/send" && req.method === "GET") {
      return new Response(sendPage(), { headers: { "Content-Type": "text/html" } })
    }
    if (path === "/send-files" && req.method === "POST") {
      const form = await req.formData()
      const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0)
      const MAX_TOTAL = 25 * 1024 * 1024
      if (files.length === 0) {
        return new Response(`<div class="flash error">No files selected.</div>`, {
          headers: { "Content-Type": "text/html" },
        })
      }
      if (files.length > 25) {
        return new Response(`<div class="flash error">Too many files (Amazon limit: 25 per email).</div>`, {
          headers: { "Content-Type": "text/html" },
        })
      }
      const total = files.reduce((n, f) => n + f.size, 0)
      if (total > MAX_TOTAL) {
        return new Response(`<div class="flash error">Total exceeds 25 MB (Amazon limit).</div>`, {
          headers: { "Content-Type": "text/html" },
        })
      }
      const s = store.settings
      const attachments = await Promise.all(
        files.map(async (f) => ({ filename: f.name, content: Buffer.from(await f.arrayBuffer()) })),
      )
      try {
        const { sendKindleEmail } = await import("./mailer")
        await sendKindleEmail(
          { host: s.smtpHost, port: s.smtpPort, user: s.smtpUser, pass: s.smtpPass, from: s.smtpUser },
          s.kindleAddress,
          `paperdeck: ${attachments.length} file${attachments.length > 1 ? "s" : ""}`,
          attachments,
        )
        for (const f of attachments) {
          store.addHistory({ id: `manual-${Date.now()}-${f.filename}`, title: f.filename, sentAt: new Date().toISOString(), ok: true })
        }
        return new Response(
          `<div class="flash">Sent ${attachments.length} file${attachments.length > 1 ? "s" : ""} to Kindle.</div>`,
          { headers: { "Content-Type": "text/html" } },
        )
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        return new Response(`<div class="flash error">Send failed: ${msg}</div>`, {
          headers: { "Content-Type": "text/html" },
        })
      }
    }

    // history
    if (path === "/history") {
      return new Response(historyPage(store.history), { headers: { "Content-Type": "text/html" } })
    }

    // settings
    if (path === "/settings" && req.method === "GET") {
      return new Response(settingsPage(store.settings), { headers: { "Content-Type": "text/html" } })
    }
    if (path === "/settings" && req.method === "POST") {
      const b = await body(req)
      const prev = store.settings
      store.updateSettings({
        readeckUrl: b.readeckUrl?.replace(/\/$/, "") || prev.readeckUrl,
        readeckToken: b.readeckToken || prev.readeckToken,
        smtpHost: b.smtpHost || prev.smtpHost,
        smtpPort: Number(b.smtpPort) || prev.smtpPort,
        smtpUser: b.smtpUser || prev.smtpUser,
        smtpPass: b.smtpPass || prev.smtpPass,
        kindleAddress: b.kindleAddress || prev.kindleAddress,
        automation: {
          enabled: b.automationEnabled === "on",
          intervalHours: Number(b.intervalHours) || prev.automation.intervalHours,
          maxPerRun: Number(b.maxPerRun) || prev.automation.maxPerRun,
        },
      })
      return new Response(settingsPage(store.settings, true), { headers: { "Content-Type": "text/html" } })
    }
    if (path === "/test" && req.method === "POST") {
      const s = store.settings
      const readeck = new Readeck(s.readeckUrl, s.readeckToken)
      const readeckOk = await readeck.testConnection()
      return new Response(
        settingsPage(store.settings, true, `Readeck connection: ${readeckOk ? "✅ ok" : "❌ failed (check URL/token)"}. Test email: check history after sending.`),
        { headers: { "Content-Type": "text/html" } },
      )
    }

    return new Response("Not found", { status: 404 })
  },
})

startAutomation(store)
console.log(`paperdeck listening on http://localhost:${PORT}`)
