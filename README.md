# paperdeck

Send [Readeck](https://readeck.org) articles to your Kindle — a small self-hosted
control panel with a queue view, manual send, send history, and configurable
automation.



## Why

Readeck is a great read-it-later server with excellent EPUB export, but getting
articles onto a Kindle is manual. paperdeck gives you a small web UI where you
can see your unread queue, pick what gets sent, and optionally automate the
rest on a schedule.

## Features

- **Queue view** — unread Readeck bookmarks with title, site, and length
- **Select & send** — one or many articles, bundled as EPUB attachments
- **Send history** — what was delivered when, with errors
- **Automation** — optional schedule (interval + max per run), configurable from the UI
- **Single binary-ish** — one Bun process, JSON-file state, no database
- **Simple auth** — one password, cookie session

## Quick start

```sh
git clone https://github.com/justEstif/paperdeck
cd paperdeck
PAPERDECK_PASSWORD=yourpassword bun run src/index.ts
```

Then open http://localhost:3000, log in, and fill in Settings:

1. **Readeck** — your instance URL and an [API token](https://readeck.org/en/docs) (Profile → API Tokens)
2. **SMTP** — any SMTP account (for Gmail: an [app password](https://myaccount.google.com/apppasswords))
3. **Kindle** — your Send-to-Kindle address (`you_XY@kindle.com`), and make sure
   your SMTP address is in Amazon's *Approved Personal Document E-mail List*

### Docker

```sh
echo "PAPERDECK_PASSWORD=yourpassword" > .env
docker compose up -d
```

## How it works

- Unread bookmarks are pulled from Readeck's API
- Selected articles are exported as EPUB (`/api/bookmarks/{id}/article.epub`)
  and emailed as attachments via SMTP
- Successfully sent articles are archived in Readeck (so they leave the queue)
- State (settings + history) lives in `data/state.json`

## Configuration

| Env var | Default | Purpose |
|---|---|---|
| `PAPERDECK_PASSWORD` | — (required) | Login password |
| `PORT` | `3000` | HTTP port |
| `DATA_DIR` | `./data` | Where state.json lives |

Everything else is configured in the web UI.

## Development

```sh
bun install
PAPERDECK_PASSWORD=dev bun run dev   # watch mode
bun x tsc --noEmit                   # typecheck
```

## License

AGPL-3.0-or-later
