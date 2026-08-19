// Settings + send history, persisted to a JSON file.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs"
import { dirname } from "node:path"

export interface Settings {
  readeckUrl: string
  readeckToken: string
  smtpHost: string
  smtpPort: number
  smtpUser: string
  smtpPass: string
  kindleAddress: string
  automation: {
    enabled: boolean
    intervalHours: number
    maxPerRun: number
  }
}

export interface HistoryEntry {
  id: string
  title: string
  sentAt: string
  ok: boolean
  error?: string
}

export interface State {
  settings: Settings
  history: HistoryEntry[]
}

export const DEFAULT_SETTINGS: Settings = {
  readeckUrl: "",
  readeckToken: "",
  smtpHost: "",
  smtpPort: 587,
  smtpUser: "",
  smtpPass: "",
  kindleAddress: "",
  automation: { enabled: false, intervalHours: 2, maxPerRun: 10 },
}

export class Store {
  private state: State
  constructor(private path: string) {
    this.state = this.load()
  }

  private load(): State {
    if (!existsSync(this.path)) return { settings: DEFAULT_SETTINGS, history: [] }
    try {
      return JSON.parse(readFileSync(this.path, "utf8"))
    } catch {
      return { settings: DEFAULT_SETTINGS, history: [] }
    }
  }

  private save() {
    mkdirSync(dirname(this.path), { recursive: true })
    writeFileSync(this.path, JSON.stringify(this.state, null, 2))
  }

  get settings(): Settings {
    return this.state.settings
  }

  updateSettings(patch: Partial<Settings>) {
    this.state.settings = { ...this.state.settings, ...patch }
    this.save()
  }

  addHistory(entry: HistoryEntry) {
    this.state.history.unshift(entry)
    this.state.history = this.state.history.slice(0, 500)
    this.save()
  }

  get history(): HistoryEntry[] {
    return this.state.history
  }
}
