# Decision log, overnight 2026-12-29

Repo: LuigiRaffaeleSianoCanoro/shiplog. Branch: `overnight/shiplog-demo-2026-12-29`. Base: `main` at `32c7583`.

## Evidence read

- `README.md`, `ROADMAP.md` (Next and Later), `docs/BACKLOG.md`, `PROGRESS.md`
- Open issues: #33 to #40, all labeled `good first issue` and reserved for community PRs
- Open PRs: Dependabot bumps (#95, #97, #104 to #110) and draft #100 (site prerender). None touched.
- `main` history: #83 shipped the next-release preview (backlog 21). #84 shipped Run batch now (backlog 10). #81 shipped the public-page outage status (backlog 7).
- Linear: the connected workspaces only have Pavla, FabricaDeContenido, and Licitaciones. No Shiplog team or project. Backlog for this night is in `docs/overnight-2026-12-29/backlog.md`.
- Paper: no Shiplog design file. Design tokens stay in `app/globals.css` (cream, navy, signal red, Oswald, Manrope). Harbor stays on public changelog pages only.

## Chosen opportunity

**Edit the next release draft on the dashboard before the batch runs.**

Why:

- The overnight brief asked for a release preview with the next version draft, included entries, excluded entries with reasons, and editing before publish.
- The read-only preview and the flush button already exist. What is still missing is the draft itself: Keep a Changelog sections, a suggested version, and a way to fix a bullet or leave a PR out without opening each pull request and commenting `/shiplog entry` or `/shiplog skip`.
- The queued job already stores `QueuedEntry` JSON, and `batchPrompt` already uses `entry` verbatim. Saving an edit onto that record changes what the next agent run writes, with no new store table and no production credentials.
- Scope fits one night: pure draft builder, session-gated save, dashboard UI, local fixtures.

## Discarded

- **Release preview (backlog 21).** Already on `main` in #83. Rebuilding it would duplicate shipped work.
- **Manual batch flush (backlog 10).** Already on `main` in #84.
- **Public changelog 503 (backlog 7).** Already on `main` in #81.
- **MCP auth with per-repo tokens (backlog 19).** Needs a token format, storage, and a threat review. A demo that mints tokens is the wrong overnight cut, and Later still asks for product direction.
- **Paid hosted plan (backlog 24).** Unscoped.
- **Origin marketplace publish and GitHub Marketplace.** Need the maintainer.
- **Good first issues #33 to #40.** Reserved for community contributors.
- **Roadmap and backlog doc refresh.** Useful, but it is not a demo Luigi can click. Noted here: Next still lists items that already merged.

## Product decisions

- 2026-12-29. Draft text lives on the queued job. An edited bullet sets `entry` and `section` on the existing `QueuedEntry` JSON. The next batch or release prompt already treats `entry` as verbatim, so the agent writes the edited line.
- 2026-12-29. Leaving a PR out from the dashboard marks the job `ignored` and stores the original queued payload beside `excluded: "dashboard"`, so Restore can put it back. Label, author, and type skips stay unrestorable: those rules live in `.shiplog.yml` and PR comments.
- 2026-12-29. Only the installation session may edit. The operator token can read the draft and cannot save, leave out, or restore. Same rule as Run batch now.
- 2026-12-29. Suggested version reads the stored changelog (`latestVersion` + `suggestBump` on the draft). No Origin or GitHub call when the dashboard opens.
- 2026-12-29. Local demo uses a JSON file store, a fixture installation, and a local-only entry at `/dashboard/demo`. The entry sets a session cookie and 404s on Vercel, whenever a Blob store is connected, and whenever `SHIPLOG_DEMO_RELEASE_DRAFT` is unset. The launcher clears hosted credentials so the demo does not call Cursor, GitHub, Blob, or Neon.
- 2026-12-29. "Write draft to changelog" is part of that local demo only. It replaces `[Unreleased]` in the file store so the public page can show the edited draft. Production agent mode still writes `CHANGELOG.md` through the existing batch run.
- 2026-12-29. Dashboard styling stays on the marketing palette. Harbor colors stay on `/{namespace}/{repo}`.
- 2026-12-29. Paper was unavailable for this product, so spacing, type, and color tokens are the existing CSS variables. No new logo.

## UI decisions

- Two columns on desktop: draft sections on the left, left-out list and markdown on the right. One column on a narrow screen.
- A bullet row is the edit target. The editor and Leave out open in the row. No modal, and no Leave out link on every closed row.
- Breaking is the only badge on a bullet. Section names are headings, not pills.
- Copy is short English, matching the rest of the dashboard.
