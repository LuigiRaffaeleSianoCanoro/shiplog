import type { Store } from "./store/types";

export const DEMO_INSTALLATION_ID = "demo_local";
export const DEMO_NAMESPACE = "acme";
export const DEMO_REPO = "web";
export const DEMO_REPO_SLUG = `${DEMO_NAMESPACE}/${DEMO_REPO}`;

const CHANGELOG = `# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.0.0] - 2026-11-01

### Added
- First public changelog (#1)
`;

function queued(id: string, number: string, title: string, at: string, extra: Record<string, unknown> = {}) {
  return {
    id, deliveryId: id, installationId: DEMO_INSTALLATION_ID, repo: DEMO_REPO_SLUG,
    prNumber: number, prUrl: `https://example.test/acme/web/pull/${number}`,
    kind: "changelog" as const, mode: "cursor" as const, status: "queued" as const, createdAt: at,
    result: JSON.stringify({
      number, url: `https://example.test/acme/web/pull/${number}`, title, body: "",
      section: null, breaking: false, batch: "release", ...extra,
    }),
  };
}

/** Idempotent fixture seed for the local release-draft demo. */
export async function seedReleaseDraftDemo(store: Store): Promise<void> {
  await store.upsertInstallation({
    id: DEMO_INSTALLATION_ID, namespace: DEMO_NAMESPACE, status: "active",
    createdAt: "2026-11-01T00:00:00Z", provider: "origin",
  });
  const existing = await store.listJobs(DEMO_INSTALLATION_ID);
  if (existing.length) return;
  await store.putChangelog(DEMO_REPO_SLUG, CHANGELOG);
  await store.putJob({
    id: "demo-rel-9", deliveryId: "demo-rel-9", installationId: DEMO_INSTALLATION_ID, repo: DEMO_REPO_SLUG,
    prNumber: "9", prUrl: "https://example.test/acme/web/pull/9", kind: "release", mode: "cursor",
    status: "done", createdAt: "2026-11-01T10:00:00Z", result: "released 1.0.0",
  });
  await store.putJob(queued("demo-q-10", "10", "feat: dark mode for settings", "2026-11-02T10:00:00Z"));
  await store.putJob({
    id: "demo-skip-11", deliveryId: "demo-skip-11", installationId: DEMO_INSTALLATION_ID, repo: DEMO_REPO_SLUG,
    prNumber: "11", prUrl: "https://example.test/acme/web/pull/11", kind: "changelog", mode: "cursor",
    status: "ignored", createdAt: "2026-11-03T10:00:00Z", result: "excluded by type chore",
  });
  await store.putJob(queued("demo-q-12", "12", "chore(deps): bump next from 16.4.2 to 16.4.5", "2026-11-04T10:00:00Z", { bot: true }));
  await store.putJob(queued("demo-q-13", "13", "fix!: login loop", "2026-11-05T10:00:00Z", {
    section: "Fixed", entry: "Login no longer loops on Safari", breaking: true,
  }));
  await store.putJob(queued("demo-q-14", "14", "chore(deps): bump zod from 3.1.0 to 3.2.0", "2026-11-06T10:00:00Z", { bot: true }));
  await store.putJob(queued("demo-q-15", "15", "feat: export the changelog as JSON", "2026-11-07T10:00:00Z"));
}
