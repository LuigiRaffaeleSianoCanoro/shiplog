# Self-host Shiplog on Vercel

Run your own private Shiplog instance for your Cursor Origin namespace. This guide targets **Vercel Hobby** (free tier, personal non-commercial use) with a **private Vercel Blob** store. Supabase is optional if you already use it elsewhere.

## What you need

- A Cursor account with permission to create an **Origin App** (private apps are fine).
- A Vercel account (Hobby is enough for personal use).
- About fifteen minutes for first-time setup.

## 1. Create your Origin App

1. Open [Origin App settings](https://cursor.com/codebase/settings/apps) and create a new app (keep it **private** until you are ready to publish).
2. Set the **webhook URL** to `https://<your-vercel-host>/api/webhooks/origin`.
3. Set the **installation redirect URL** to `https://<your-vercel-host>/api/install/callback` (exact match; no trailing slash on the path).
4. Subscribe to these **events** (installation events are always sent):
   - `pull_request.merged`
   - `pull_request.comment.created`
   - `repository.pushed`
5. Request these **scopes**:
   - `repository:pull_requests:read`
   - `repository:pull_requests:reviews:write` (PR comments)
   - `repository:contents:read` (read `.shiplog.yml` and changelog paths)
   - Only if you want Shiplog to open changelog PRs itself (not required for keyless mode): `repository:pull_requests:write` and `repository:contents:write`
6. Copy the **App ID** and **private key** from the app settings. Store them only in Vercel environment variables, never in git.

## 2. Deploy to Vercel

Use the **Deploy to Vercel** button in the [README](../README.md#self-host), or import the repository manually.

1. Create a new Vercel project from `https://github.com/LuigiRaffaeleSianoCanoro/shiplog` (default branch `main`).
2. Framework preset: **Next.js**. Root directory: repository root. Build command `npm run build`, install `npm i`.
3. In the Vercel project, open **Storage**, create a **Blob** store, set it to **private**, and **connect** it to this project. Vercel injects `BLOB_READ_WRITE_TOKEN` (and may set `BLOB_STORE_ID`). You do not paste those manually.
4. After the first deploy, note your production URL (for example `https://shiplog-yourname.vercel.app`). You will use it for `SHIPLOG_INSTALL_ORIGIN` and for the Origin app URLs in step 1.

### Vercel Hobby limits (be honest)

- Hobby is for **personal, non-commercial** use. Team or commercial hosting needs a paid plan.
- **Cron** on Hobby runs at most **once per day**. This repo schedules `/api/cron/poll` at 09:00 UTC daily and `/api/cron/backfill-namespace-index` at 09:30 UTC on Mondays (`vercel.json`). The backfill rebuilds the namespace index blobs so public pages skip the slow installation scan; after a mass reinstall you can run it yourself with `curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR-DEPLOY/api/cron/backfill-namespace-index`. Agent polling also runs when someone opens the dashboard. For faster polling you can call `/api/cron/poll` yourself with `Authorization: Bearer <CRON_SECRET>` (for example from an external scheduler), or use Supabase `pg_cron` as described in the README.
- Function duration and bandwidth limits apply; Shiplog keeps webhook work in `after()` and returns 202 quickly.

## 3. Environment variables

Set these in the Vercel project **Settings → Environment Variables** for Production (and Preview if you test installs there). See `.env.example` in the repo for the same list with comments.

### Required for a production Vercel deploy

- `ORIGIN_APP_ID` — your Origin App ID (`app_…`).
- `ORIGIN_APP_PRIVATE_KEY` — PEM private key from the app. In Vercel, paste the full key; you may use `\n` for newlines in a single line.
- `SHIPLOG_KEY_ENC` — 32-byte AES master key, base64. Generate with `openssl rand -base64 32`. Used to encrypt stored Cursor API keys at rest.
- `CRON_SECRET` — random string; required so `/api/cron/poll` is not public. Cron requests must send `Authorization: Bearer <CRON_SECRET>`.
- `CRON_POLL_LOCK_TTL_MS` — optional; overlap-guard TTL in milliseconds for concurrent `/api/cron/poll` requests (default 90000).
- `SHIPLOG_INSTALL_ORIGIN` — canonical HTTPS origin of **this** deployment, no trailing slash (for example `https://shiplog-yourname.vercel.app`). Must match an entry in the Origin app `installationRedirectUris`. Installs started on another host redirect here first. This is the install and callback host. It is not the marketing canonical.
- `SHIPLOG_PUBLIC_ORIGIN` — HTTPS origin used for marketing canonical URLs, `sitemap.xml` and the `Sitemap:` line in `robots.txt` (no trailing slash). Defaults to `https://shiplog.help`. Self-hosters set this to their own site. Leave it unset only when that default is correct.

### AI and cost mode (pick one posture)

- `SHIPLOG_LLM_PROVIDER` — `cursor` (default, production path) or `neon` (operator test mode via Neon AI Gateway).
- `SHIPLOG_BYOK_ENABLED` — `true` (default) shows the setup flow to paste a Cursor API key. Set to **`false`** for **keyless mode**: Shiplog only posts ready-to-run prompts on PRs. **No LLM cost on your Cursor plan** (recommended default for self-hosters who want zero spend).

For **Neon test mode** only (`SHIPLOG_LLM_PROVIDER=neon`):

- `NEON_AI_GATEWAY_BASE_URL`
- `NEON_AI_GATEWAY_TOKEN`
- `SHIPLOG_NEON_MODEL` (optional, default `claude-opus-5-5`)

### Optional GitHub App (same Vercel deploy)

For GitHub-native or GitHub-mirrored repos (tag pushes and webhooks from GitHub), create a **GitHub App** and set:

- `GITHUB_APP_ID` — numeric app id from GitHub App settings.
- `GITHUB_APP_PRIVATE_KEY` — PEM private key generated for the app (paste in Vercel; `\n` escapes allowed).
- `GITHUB_WEBHOOK_SECRET` — secret you configure on the GitHub App webhook (used for `X-Hub-Signature-256`).
- `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` — the GitHub App's OAuth client (App settings, **Client ID** and **Generate a new client secret**). Required: the install callback only issues a session after the state cookie matches **and** the GitHub user who completed OAuth can access the installation (`GET /user/installations`). Without them the callback answers 503.

In the GitHub App settings:

- **Webhook URL:** `https://<your-vercel-host>/api/webhooks/github`
- **Setup URL:** `https://<your-vercel-host>/api/github/install/callback`
- **Callback URL (user authorization):** the same `https://<your-vercel-host>/api/github/install/callback`. Shiplog sends the user through GitHub's OAuth authorize step with this `redirect_uri` to verify who installed. Optionally tick **Request user authorization (OAuth) during installation** to do it in one hop.
- **Repository permissions:**
  - **Contents:** Read and write (read `.shiplog.yml`, changelog paths, and optional history backfill commits)
  - **Issues:** Read and write (PR conversation comments for acknowledgements and prompt fallback)
  - **Pull requests:** Read (merged PRs, changed files, review comments for `/shiplog` commands)
  - **Metadata:** Read-only (required by GitHub)
- **Organization permissions (recommended for org installs):** **Members:** Read-only (collaborator permission checks for `/shiplog` commands)
- **Subscribe to events:** `Installation`, `Pull request`, `Issue comments`, `Pull request review comments`, `Push` (for tags)

Users can install with `https://<your-host>/api/github/install/start` (same `SHIPLOG_INSTALL_ORIGIN` bounce rules as Origin). Open `/setup` without an `installation_id` to see links to both install paths. Origin App install remains the primary path; both providers can be installed on the same host with **separate** installation records, keys, and uninstall flows. The dashboard shows a **Provider** column (Origin vs GitHub).

### Optional

- `SHIPLOG_DASHBOARD_TOKEN` — if set, the all-installations dashboard requires `?token=` or a `Authorization: Bearer` header with this value.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` — use Supabase instead of Blob if you prefer (see `supabase/migrations/0001_shiplog.sql`). Not required when Blob is connected.
- `ORIGIN_API_BASE` — override Origin API base (default `https://api.cursor.com/v1/origin`).
- `GITHUB_API_BASE` — override GitHub REST API host (default `https://api.github.com`). Used by local Playwright e2e mocks only.
- `GITHUB_OAUTH_BASE` — override GitHub web host for user OAuth (default `https://github.com`). Used by local Playwright e2e mocks only.
- `CURSOR_API_BASE` — override Cursor API base (default `https://api.cursor.com`).
- `ORIGIN_JWKS_URL` — override JWKS URL for webhook verification (default production Cursor JWKS). Local tests only.
- `SHIPLOG_INSECURE_WEBHOOKS` — `true` skips webhook signatures when `NODE_ENV` is not `production`. **Never set on Vercel production.**
- `SHIPLOG_QUEUE_STALE_DAYS`: how many days a PR queued by `batch: release` or `batch: daily` may wait before the cron poll recovers it (default 14, `0` turns it off). If the installation has no Cursor key any more, Shiplog posts every queued PR as one ready-to-run prompt on the newest PR and closes the queue, at $0. With a key, it never launches an agent on its own. It comments once on the newest PR, asking for `/shiplog release` (or, for `daily`, to check the key), and the PRs stay queued. The poll response reports `stale.recovered` and `stale.reminded`.
- `SHIPLOG_ALLOW_HTTP_NOTIFY` — `true` allows `http://127.0.0.1` or `http://localhost` notify URLs (Playwright e2e and local dev only). Production still requires `https:`, and the flag is ignored on Vercel (`VERCEL=1`). Notify URLs that point at loopback, private, link-local (cloud metadata), CGNAT or reserved addresses, or at `localhost`, `*.local` or `*.internal` names, are rejected. Delivery also resolves the hostname and skips it when any address is internal, and never follows redirects.
- `NEXT_PUBLIC_POSTHOG_KEY` — PostHog project API key (public; safe in the browser). When unset, analytics is disabled.
- `NEXT_PUBLIC_POSTHOG_HOST` — PostHog ingest host (default `https://us.i.posthog.com`). The app proxies browser traffic through `/ingest` on your domain.

### Local development only

- `SHIPLOG_DATA_FILE` — path for JSON file storage when not on Vercel and Blob is not configured (default `.data/shiplog.json`).

## Changelog read API and MCP

After deploy, public changelog JSON is available at `/api/v1/changelogs/{namespace}/{repo}` (same visibility rules as `/{namespace}/{repo}`). Monorepo paths use `?changelog=…`. A read-only MCP server is at `/api/mcp` with tools `get_changelog`, `get_release`, and `list_packages`. See the [README](../README.md#read-only-changelog-api-and-mcp-roadmap-item-14) for curl examples and how to add the MCP URL in Cursor.

### Fair use and rate limits

Both surfaces are public and unauthenticated, so Shiplog limits each client IP:

- `SHIPLOG_RATE_LIMIT_API`: requests per minute across the three `/api/v1/changelogs` routes (default 120).
- `SHIPLOG_RATE_LIMIT_MCP`: requests per minute to `/api/mcp` (default 60).
- `0` turns a limit off. Any other value that is not a whole number falls back to the default.

Over the limit, the API answers `429 {"error":"rate_limited"}` with `Retry-After` and `Cache-Control: no-store`. MCP answers the same with its CORS headers. Counters live in each function instance's memory, so the limit is per instance and resets on a cold start. It stops one noisy client without any paid service. If you need one global limit, add a rate-limit rule in the Vercel Firewall for `/api/v1/` and `/api/mcp`.

CDN-cached API responses (`s-maxage=300`) do not reach the function and do not count. Clients are keyed by `x-real-ip`, then the first `x-forwarded-for` entry, and IPv6 clients share one budget per /64. Vercel sets those headers itself. If you self-host behind another proxy, it must overwrite them, or clients can pick their own key.

`SHIPLOG_MCP_ALLOWED_ORIGINS` (comma-separated, for example `https://app.example.com`) restricts which **browser** origins may call `/api/mcp`. A request whose `Origin` is not listed gets `403 {"error":"origin_not_allowed"}`, and listed origins are echoed in `Access-Control-Allow-Origin`. Agents and CLIs send no `Origin` header and are not affected. Leave it empty to keep MCP open to any origin (`*`).

### Set by the platform (do not copy into `.env.local` for Vercel)

- `BLOB_READ_WRITE_TOKEN`, `BLOB_STORE_ID` — injected when a Blob store is linked to the project.
- `VERCEL` — set on Vercel; without Blob or Supabase the app refuses to start in production.
- `VERCEL_URL` — deployment hostname (previews); used only when `SHIPLOG_INSTALL_ORIGIN` is unset for canonical feed URLs.
- `NODE_ENV` — set by Next.js (`production` on Vercel).

## 4. Install Shiplog in your namespace

1. Confirm `GET https://<your-host>/api/health` returns `ok: true` and `storage: "vercel-blob"`. The public JSON is `ok`, `origin`, `storage` and `storageReadable`. It does not include the LLM provider or whether key entry is on.
2. **Origin (primary):** open `https://<your-host>/api/install/start` while logged into Cursor. Complete the Origin consent screen for your user or team namespace.
3. **GitHub App (optional):** open `https://<your-host>/api/github/install/start` while logged into GitHub. Pick the org or user and repositories on GitHub.
4. On `/setup`, either paste a Cursor API key (BYOK) or, if you set `SHIPLOG_BYOK_ENABLED=false`, finish setup without a key and use prompt-only changelog updates.

## 5. Verify

- Merge a small `feat:` PR in a connected repo and check for a Shiplog comment or changelog job on the dashboard.
- Optionally comment `/shiplog release v0.0.1` on a PR to exercise release notes.

## Community

Questions and show-and-tell for self-hosters are welcome at [mardelplata.dev.ar](https://mardelplata.dev.ar) when you want a human audience beyond GitHub issues.

## Security reminders

- Rotate `SHIPLOG_KEY_ENC` only with a planned re-encryption flow; changing it invalidates stored keys.
- Never commit `.env.local`, PEM files, or Vercel env exports.
- Keep the Blob store **private**; changelog and encrypted keys must not be world-readable.
