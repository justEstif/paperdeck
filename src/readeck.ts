// Readeck API client
export interface ReadeckBookmark {
  id: string
  title: string
  url: string
  site_name?: string
  created: string
  is_archived: boolean
  labels: string[]
  read_progress: number
  word_count?: number
  reading_time?: number
}

export class Readeck {
  constructor(private base: string, private token: string) {}

  private headers(accept = "application/json") {
    return { Authorization: `Bearer ${this.token}`, Accept: accept }
  }

  async listUnarchived(): Promise<ReadeckBookmark[]> {
    const res = await fetch(`${this.base}/api/bookmarks?limit=50&sort=created&order=desc`, {
      headers: this.headers(),
    })
    if (!res.ok) throw new Error(`readeck list failed: ${res.status}`)
    return res.json()
  }

  async getEpub(id: string): Promise<ArrayBuffer> {
    const res = await fetch(`${this.base}/api/bookmarks/${id}/article.epub`, {
      headers: this.headers("application/epub+zip"),
    })
    if (!res.ok) throw new Error(`epub fetch failed for ${id}: ${res.status}`)
    return res.arrayBuffer()
  }

  async archive(id: string): Promise<void> {
    const res = await fetch(`${this.base}/api/bookmarks/${id}`, {
      method: "PATCH",
      headers: { ...this.headers(), "Content-Type": "application/json" },
      body: JSON.stringify({ is_archived: true }),
    })
    if (!res.ok && res.status !== 404) throw new Error(`archive failed for ${id}: ${res.status}`)
  }

  async testConnection(): Promise<boolean> {
    try {
      const res = await fetch(`${this.base}/api/bookmarks?limit=1`, { headers: this.headers() })
      return res.ok
    } catch {
      return false
    }
  }
}
