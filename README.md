# Shiplog — your merges, written up

AI changelog & release notes for **Cursor Origin**. An Origin App that turns each merged PR into a [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) entry and each version tag into release notes. Agents run on the installer's own Cursor plan.

## How it works
| Trigger | Origin event | What Shiplog does |
|---|---|---|
| Install | redirect to `/api/install/callback?installation_receipt=<JWT>` + `installation.created` | Verifies the receipt (EdDSA, `typ origin-installation-receipt+jwt`, iss/aud/exp via JWKS), reads the installation id from `sub`, sets a signed session cookie, sends you to `/setup` |
| PR merged | `pull_request.merged` | Classifies the title (feat→Added, fix→Fixed…) and drafts the entry |
| Version tag | `repository.pushed` with `refUpdates[].ref` = `refs/tags/vX.Y.Z` | Moves Unreleased into `## [X.Y.Z] - YYYY-MM-DD` with a summary. **Native Origin repos only**: Origin does not deliver `repository.pushed` for GitHub-mirrored repos. Planned GitHub App path (tag `push` on GitHub): [docs/adr/0012-github-app.md](docs/adr/0012-github-app.md) |
| PR comment | `pull_request.comment.created` with `/shiplog release vX.Y.Z` | Same as a tag (works on mirrored repos too) |
| Uninstall | `installation.deleted` | Marks the installation Disconnected, deletes the key, ignores later webhooks |

### Modes
1. **Cursor key (production default).** The installer pastes a Cursor user or service-account API key on `/setup`. This is the path Cursor confirmed (support ticket T-H28768). Origin installation tokens can't call `POST /v1/agents`. Shiplog launches a cloud agent with `autoCreatePR: true` that edits only `CHANGELOG.md`. It polls `GET /v1/agents/{id}/runs/{runId}` and posts the PR link from `run.git.branches[].prUrl` back on the source PR.
2. **No key (fallback).** Shiplog posts a PR comment with a ready-to-run prompt; this costs $0 of anyone's LLM. `SHIPLOG_BYOK_ENABLED=false` forces this mode for everyone.
3. **Test mode** (`SHIPLOG_LLM_PROVIDER=neon`). Shiplog drafts entries and notes directly through an OpenAI-compatible gateway (Neon AI Gateway, `claude-opus-5-5`) and keeps the changelog in storage. This is for end-to-end testing without Cursor keys.

## Per-repo config (.shiplog.yml)

Optional. Put it at the repo root (default branch). Every key is optional; bad values fall back to defaults.

```yaml
sections:            # extra prefix to section mappings (Added, Changed, Deprecated, Removed, Fixed, Security)
  deps: Security
exclude:
  labels: [skip-changelog]          # default
  authors: [dependabot, "renovate*", bots]   # "bots" matches any app or service account
language: en
tone: concise, user-facing
changelog: CHANGELOG.md
mode: agent          # or "prompt": never launch an agent, post a ready-to-run prompt instead
batch: off           # "release": one agent per release; "daily": one agent per repo per day (cron)
notes:
  audiences: [technical, customer]   # omit or leave empty to disable
  languages: [en, es]                # defaults to en and es when audiences are set
notify:
  webhooks:          # optional HTTPS URLs (Slack, Discord, or generic JSON POST)
    - https://hooks.slack.com/services/…
history:             # initial CHANGELOG backfill on install (merged PRs + semver tags)
  enabled: true
  max_prs: 100
  max_tags: 50
packages:            # optional monorepo: one changelog per package (roadmap item 13)
  web:
    paths: [packages/web/**]
    changelog: packages/web/CHANGELOG.md
  api:
    paths: [packages/api/**]
    changelog: packages/api/CHANGELOG.md
orphan: root         # when packages is set: root = unmatched files use `changelog`; ignore = skip them
powered_by: true     # show "Changelog by Shiplog" on the public page at /{namespace}/{repo} (default on; set false to hide)
group_bots: false    # batch mode: fold bot PRs (Dependabot, Renovate, any app) into one "Dependency updates" bullet
skip_types: []       # conventional types left out, e.g. [chore, ci, test, build]; an installer's /shiplog entry brings a PR back
sync_from_git: false # public page, feeds, v1 API, and MCP read the changelog file from the default branch (default off; store is the fallback)
```

Public changelog pages show a small **Changelog by Shiplog** badge by default. Disable it per repo with `powered_by: false` in `.shiplog.yml`.

Agent and prompt modes write `CHANGELOG.md` in git, while the public page normally reads the Blob store, so the page can lag. Set `sync_from_git: true` to read the configured changelog path from the default branch instead. The store is used when that read fails, times out after 2 seconds, or the file is missing. The HTML page, RSS/JSON feeds, v1 API, and MCP share this path. Cached public pages may stay stale for up to 5 minutes (ISR).

## Sponsors

Shiplog is open source. GitHub Sponsors for the maintainer: [github.com/sponsors/LuigiRaffaeleSianoCanoro](https://github.com/sponsors/LuigiRaffaeleSianoCanoro). The repo includes [`.github/FUNDING.yml`](.github/FUNDING.yml) so GitHub can surface the sponsor link. Public backer recognition (opt-in) lives in [BACKERS.md](BACKERS.md).

When `notes.audiences` is set, Shiplog also drafts **technical** and **customer-facing** release notes in each listed language. In test mode (Neon) they are stored under a repo key like `owner/repo::notes::1.2.0` and posted on the release comment. With a Cursor key, the release agent is asked to write `.shiplog/notes/<version>/<audience>.<lang>.md` files alongside the changelog.

Installation-wide webhooks can also be set on `/setup` (same session as the Cursor key). Shiplog POSTs on changelog entries and releases; failures are logged only.

## Read-only changelog API and MCP (roadmap item 14)

The same changelog data as the public page (`/{namespace}/{repo}`) is available as versioned JSON and through a read-only MCP server. Visibility matches the public site: only **active** installations, safe slug segments, no disconnected installs.

### HTTP JSON API (`apiVersion: v1`)

- `GET /api/v1/changelogs/{namespace}/{repo}` — full structured changelog (releases, sections, links to feeds and MCP).
- `GET /api/v1/changelogs/{namespace}/{repo}/releases/{version}` — one release (`version` may include or omit a `v` prefix).
- `GET /api/v1/changelogs/{namespace}/{repo}/packages` — root flag plus monorepo changelog paths discovered in storage (excludes notes and notify blobs).

- Monorepo: add `?changelog=packages/web/CHANGELOG.md` on the changelog or release endpoints.

Successful responses use `Cache-Control: public, s-maxage=300, stale-while-revalidate=600`. A 503 `store_unavailable` uses `no-store`.

Machine-readable contract: [docs/openapi/v1-changelogs.yaml](docs/openapi/v1-changelogs.yaml) (OpenAPI 3.1). `test/openapi-drift.test.ts` calls the real routes and fails when a response stops matching it.

Example:

```bash
curl -sS "https://<your-host>/api/v1/changelogs/luigi/shiplog-demo"
curl -sS "https://<your-host>/api/v1/changelogs/luigi/shiplog-demo/releases/1.0.0"
```

### MCP server (Streamable HTTP)

Endpoint: `https://<your-host>/api/mcp` (stateless, read-only tools).

Tools:

- `get_changelog` — `{ namespace, repo, changelog? }`
- `get_release` — `{ namespace, repo, version, changelog? }`
- `list_packages` — `{ namespace, repo }`

**Cursor:** open **Settings → MCP → Add server**, choose URL / Streamable HTTP, and set the server URL to `https://<your-host>/api/mcp`. Agents can then call the tools above without extra auth (same public visibility as the changelog page).

MCP clients must send `Accept: application/json, text/event-stream` on POST requests (the MCP Streamable HTTP transport).

On first install (and on the first webhook per repo), Shiplog can seed `CHANGELOG.md` from merged pull requests and existing semver tags when the file is still empty. Re-runs are skipped unless you call `POST /api/history/backfill` from an authenticated setup session with `{ "installationId", "repo?", "force": true }`.

When `packages` is set, Shiplog loads the merged PR's changed files from the Origin API (`GET .../pulls/{number}/files`, scope `repository:pull_requests:read`, already requested) and drafts an entry in every matching package changelog. `/shiplog` commands, labels and classification apply to all targeted changelogs for that PR. Release comments include a semver suggestion per changelog file.

## PR commands

Comment on a PR before it merges. Only the installer or someone with write or admin access can run them. The latest command wins.

- `/shiplog skip` leaves this PR out of the changelog.
- `/shiplog entry "Faster cold starts on Linux"` uses this exact text as the bullet.
- `/shiplog release v1.2.0` cuts release notes.

Breaking changes (`feat!:` titles or a `BREAKING CHANGE:` footer) are marked `**BREAKING:**` in the changelog, and the release comment suggests a major, minor or patch bump.

The `no-changelog` label always skips a PR, as does any label in `exclude.labels` (default `skip-changelog`).

`skip_types` leaves out PRs by conventional-commit type and records the reason on the job (`excluded by type chore`). With `group_bots: true` and `batch: release` or `batch: daily`, bot PRs skip that type check and land as one bullet, for example `Dependency updates: next 16.4.5 (#69), hono 4.13.18 (#68)`. When a batched release is cut, the release comment ends with **Left out of the changelog, and why**: the grouped bot PRs and each PR skipped since the previous release, with its reason.

## Embed a "What's new" widget

Add one script tag to your app to show the latest changelog entries in a floating panel:

```html
<script src="https://shiplog.help/widget.js" data-feed="https://shiplog.help/OWNER/REPO/feed.json" data-lang="en" defer></script>
```

`data-lang` is `en` or `es` (defaults to the browser language). `data-limit` sets how many entries to show (default 8). The widget reads the public JSON feed, keeps the last seen version in `localStorage` for the unread badge, and renders inside a Shadow DOM so it doesn't touch your styles. It is under 5 KB gzipped and has no dependencies.

## Contributing

Pull requests and pushes to `main` run CI (`.github/workflows/ci.yml`): `npm ci`, `npx tsc --noEmit`, `npm test`, `npm run build`, and a gitleaks secret scan. See [CONTRIBUTING.md](CONTRIBUTING.md).

Project docs: [ROADMAP.md](ROADMAP.md) (public priorities on `main`) and [TRADEMARKS.md](TRADEMARKS.md) (name and logo policy). Decision log: [PROGRESS.md](PROGRESS.md). GitHub App design (roadmap item 12, shipped): [docs/adr/0012-github-app.md](docs/adr/0012-github-app.md).

## Security
- Webhooks: Origin `v1ed` scheme. Ed25519 over lowercase-hex SHA-256 of `"<webhook-id>.<webhook-timestamp>.<raw body>"`, checked against the JWKS (cached 10 min, refreshed on an unknown key), with a ±5 min window and dedupe on `webhook-id`. The receiver returns 202 and does the work in `after()`.
- Keys: AES-256-GCM, random 12-byte IV per record, installation id bound as AAD, `key_version` for rotation. Only the last 4 characters are shown and keys are never logged. Setting or removing a key requires the session cookie issued by a verified install receipt.
- Prompt injection: PR text is fenced as untrusted, and the agent is told to edit only `CHANGELOG.md`.
- Supabase: RLS on with no policies, so only the server-side service role can access the data.

## Self-host

Run your own private instance on Vercel Hobby (personal, non-commercial). Full steps, Origin app settings, and every environment variable are in **[docs/self-host.md](docs/self-host.md)**.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLuigiRaffaeleSianoCanoro%2Fshiplog%2Ftree%2Fmain&project-name=shiplog&repository-name=shiplog&env=ORIGIN_APP_ID&env=ORIGIN_APP_PRIVATE_KEY&env=SHIPLOG_KEY_ENC&env=CRON_SECRET&env=SHIPLOG_INSTALL_ORIGIN&env=SHIPLOG_LLM_PROVIDER&env=SHIPLOG_BYOK_ENABLED&envLink=https%3A%2F%2Fgithub.com%2FLuigiRaffaeleSianoCanoro%2Fshiplog%2Fblob%2Fmain%2Fdocs%2Fself-host.md)

After deploy, connect a **private** Vercel Blob store, set `SHIPLOG_INSTALL_ORIGIN` to your production URL, and create your own Origin App with the same events and scopes as below. For **zero LLM cost**, set `SHIPLOG_BYOK_ENABLED=false` (keyless prompt mode).

## Origin App settings
- Webhook URL: `https://<deploy>/api/webhooks/origin`. Callback / redirect URL: `https://<deploy>/api/install/callback`
- Events: `pull_request.merged`, `pull_request.comment.created`, `repository.pushed` (installation.* are always sent)
- Scopes: PR read (includes listing changed files for monorepo routing) + `repository:pull_requests:reviews:write` (comments). Only if Shiplog writes PRs itself: `repository:pull_requests:write`, `repository:contents:write`.

## Develop
```bash
npm i && npm test && npm run build
cp .env.example .env.local   # fill values; openssl rand -base64 32 for SHIPLOG_KEY_ENC
# local end-to-end with signed webhooks + receipt (serves a throwaway JWKS on :4455):
SHIPLOG_LLM_PROVIDER=neon ORIGIN_APP_ID=app_local ORIGIN_JWKS_URL=http://127.0.0.1:4455/keys npm start &
node scripts/e2e-local.mjs
```
Storage: **Vercel Blob, private store `shiplog-store`** in production (free on Hobby; `BLOB_READ_WRITE_TOKEN` is injected when the store is connected to the project).
- One JSON document per record under `shiplog/v1/`, with no public URLs; only server code holding the token can read it. That is the RLS / service-role-only equivalent.
- Keys are AES-256-GCM sealed before they are written.
- Delivery dedupe is atomic: `put` without `allowOverwrite` fails on an existing pathname.
- Optional: Supabase when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set (`supabase/migrations/0001_shiplog.sql`). A local JSON file is used only outside Vercel, for dev.

## Deployment (Vercel, team luigi-canoros-projects)
Production: https://shiplog-luigi-canoros-projects.vercel.app. Vercel Authentication is off, so webhooks and pages are public. Marketing canonical URLs use https://shiplog.help (`SHIPLOG_PUBLIC_ORIGIN`, default). The home page names Cursor-plan agents only when `SHIPLOG_LLM_PROVIDER` is `cursor`. `GET /api/health` reports `ok`, `origin`, `storage` and `storageReadable` only.

| Env var | Status |
|---|---|
| `SHIPLOG_KEY_ENC`, `CRON_SECRET`, `SHIPLOG_DASHBOARD_TOKEN` | generated, sensitive |
| `SHIPLOG_LLM_PROVIDER=neon`, `SHIPLOG_NEON_MODEL`, `NEON_AI_GATEWAY_*` | test mode |
| `SHIPLOG_BYOK_ENABLED=true` | set |
| `SHIPLOG_INSTALL_ORIGIN` | `https://shiplog-luigi-canoros-projects.vercel.app`. Must be the host of an entry in the Origin app's `installationRedirectUris` (exact match). `/api/install/start` on any other host (e.g. shiplog.help) redirects here first. |
| `BLOB_READ_WRITE_TOKEN` | from the connected Blob store |
| `ORIGIN_APP_ID` (`app_01m4vhdccyfywsqbd9v26h126w`), `ORIGIN_APP_PRIVATE_KEY` | set, sensitive. App JWT verified live (`GET /v1/origin/app` returned 200), and a signed Origin ping was accepted (202). |

Origin App settings: webhook URL `https://shiplog-luigi-canoros-projects.vercel.app/api/webhooks/origin`, callback URL `https://shiplog-luigi-canoros-projects.vercel.app/api/install/callback`.

Polling: `vercel.json` registers a Vercel Cron job on `GET /api/cron/poll` (daily on Hobby). Set `CRON_SECRET` in the project; Vercel sends `Authorization: Bearer <CRON_SECRET>` on cron invocations. The handler is idempotent and skips work when another poll is already running (see `CRON_POLL_LOCK_TTL_MS`).

**Hobby limits:** Vercel Hobby cron jobs run at most once per day. That is enough for `batch: daily` flushes, but agent PR links can wait until the next run unless something else polls.

**More frequent polling (no extra Vercel cost):**
- **Vercel Pro:** change the `schedule` in `vercel.json` (for example `*/15 * * * *` for every 15 minutes). Pro billing applies to the project.
- **External pinger (free):** call `https://<your-host>/api/cron/poll` on a schedule with `Authorization: Bearer $CRON_SECRET`. A copy-paste GitHub Actions workflow lives at `docs/ci/cron-poll.yml` (public repos get free Actions minutes).

Queued batch PRs never wait silently. After `SHIPLOG_QUEUE_STALE_DAYS` (default 14), the cron poll posts them as one ready-to-run prompt if the Cursor key is gone, or comments once asking for a release. It never launches an agent on its own. See [docs/self-host.md](docs/self-host.md).

The dashboard still calls `pollAgents()` when you open it (no `CRON_SECRET`); it does not flush `batch: daily` queues, so viewing the dashboard does not spend agent credits.

## Publishing (not done yet)
Per https://cursor.com/docs/origin/apps/publish:
1. Set the app to Public.
2. Record a public 5–10 min demo video covering install (personal and team namespaces, all repos and selected repos) and uninstall from both sides (Origin settings, and the Shiplog dashboard showing Disconnected).
3. Click Submit on the app settings page.

## Install (private app, owner namespace `luigi`)
Use https://shiplog-luigi-canoros-projects.vercel.app/api/install/start. It sets an anti-forgery `state` cookie and redirects to:
`https://cursor.com/codebase/apps/install?client_id=app_01m4vhdccyfywsqbd9v26h126w&scope=repository:contents:read repository:contents:write repository:pull_requests:read repository:pull_requests:reviews:read repository:pull_requests:reviews:write&redirect_uri=https://shiplog-luigi-canoros-projects.vercel.app/api/install/callback&state=…&include_granted_scopes=true` (also the re-consent link for existing installs)
(`client_id` is the Origin App ID; `repository:metadata:read` is added automatically.)

## Demo repo `luigi/shiplog-demo` (native Origin)
The repo is created and empty. A local copy with 3 commits, a `v1.0.0` tag and a `CHANGELOG.md` is on the box at `/workspace/shiplog-demo`. To push it from a machine with Origin git access:
```bash
cd shiplog-demo && git push -u origin main --tags   # remote: https://origin.cursor.com/luigi/shiplog-demo.git
```
Then:
1. Install Shiplog on `luigi` (selected repos → shiplog-demo).
2. Open and merge a `feat:` PR, and check the Shiplog comment.
3. Push tag `v1.1.0`; release notes are recorded on the dashboard. There is no PR to comment on for a tag.
