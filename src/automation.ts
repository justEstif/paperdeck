// Automation loop: polls on the configured interval when enabled.
import type { Store } from "./store"
import { Readeck } from "./readeck"
import { sendSelected } from "./sender"

export function startAutomation(store: Store) {
  let timer: ReturnType<typeof setTimeout> | null = null

  async function tick() {
    const s = store.settings
    if (s.automation.enabled && s.readeckUrl && s.kindleAddress) {
      const readeck = new Readeck(s.readeckUrl, s.readeckToken)
      try {
        const bookmarks = await readeck.listUnarchived()
        const ids = bookmarks
          .slice(0, s.automation.maxPerRun)
          .map((b) => b.id)
        if (ids.length > 0) {
          console.log(`[automation] sending ${ids.length} articles`)
          await sendSelected(store, ids)
        }
      } catch (e) {
        console.error("[automation] failed:", e)
      }
    }
    schedule()
  }

  function schedule() {
    if (timer) clearTimeout(timer)
    const hours = Math.max(0.25, store.settings.automation.intervalHours)
    timer = setTimeout(tick, hours * 3600 * 1000)
    timer.unref?.()
  }

  schedule()
  console.log(
    `[automation] started (enabled=${store.settings.automation.enabled}, interval=${store.settings.automation.intervalHours}h)`,
  )
}
