import { Readeck } from "./readeck"
import { sendKindleEmail } from "./mailer"
import type { Store } from "./store"

export interface SendResult { ok: boolean; sent: number; errors: string[] }

// Sanitize a title into a safe epub filename
function safeName(title: string, id: string): string {
  const cleaned = title.replace(/[^\w\s-]/g, "").trim().slice(0, 60).replace(/\s+/g, "_")
  return (cleaned || id) + ".epub"
}

export async function sendSelected(
  store: Store,
  ids: string[],
): Promise<SendResult> {
  const s = store.settings
  const readeck = new Readeck(s.readeckUrl, s.readeckToken)
  const errors: string[] = []
  const attachments: { filename: string; content: Buffer }[] = []
  const okIds: string[] = []
  const titles: Record<string, string> = {}

  for (const id of ids) {
    try {
      const list = await readeck.listUnarchived()
      const bm = list.find((b) => b.id === id)
      if (!bm) throw new Error("not found in queue")
      const epub = await readeck.getEpub(id)
      attachments.push({ filename: safeName(bm.title, id), content: Buffer.from(epub) })
      okIds.push(id)
      titles[id] = bm.title
    } catch (e) {
      errors.push(`${id}: ${e instanceof Error ? e.message : e}`)
    }
  }

  if (attachments.length === 0) {
    return { ok: false, sent: 0, errors }
  }

  try {
    await sendKindleEmail(
      {
        host: s.smtpHost,
        port: s.smtpPort,
        user: s.smtpUser,
        pass: s.smtpPass,
        from: s.smtpUser,
      },
      s.kindleAddress,
      `paperdeck: ${attachments.length} article${attachments.length > 1 ? "s" : ""}`,
      attachments,
    )
  } catch (e) {
    const msg = `smtp error: ${e instanceof Error ? e.message : e}`
    for (const id of okIds) {
      store.addHistory({ id, title: titles[id], sentAt: new Date().toISOString(), ok: false, error: msg })
    }
    return { ok: false, sent: 0, errors: [...errors, msg] }
  }

  for (const id of okIds) {
    await readeck.archive(id).catch(() => {})
    store.addHistory({ id, title: titles[id], sentAt: new Date().toISOString(), ok: true })
  }

  return { ok: true, sent: okIds.length, errors }
}
