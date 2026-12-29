import { BREAKING_MARK, classify, latestVersion, nextVersion, SECTIONS, stripPrefix, suggestBump, type Bump, type QueuedEntry, type Section } from "./changelog";
import { releasePreviews, skipReason, type SkippedPr } from "./release-preview";
import type { Job, Store } from "./store/types";

export { skipReason };

const REPO = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const PR = /^\d+$/;

export interface DraftBullet {
  number: string;
  url: string;
  text: string;
  section: Section;
  breaking: boolean;
  edited: boolean;
  bot: boolean;
}

export interface ReleaseDraft {
  installationId: string;
  repo: string;
  batch: "release" | "daily";
  since: string;
  previousVersion: string | null;
  suggestedBump: Bump | null;
  suggestedVersion: string | null;
  bullets: DraftBullet[];
  botBullet: string | null;
  groupedNumbers: string[];
  skipped: SkippedPr[];
  markdown: string;
  changelogFiles: string[];
}

export function isSection(value: unknown): value is Section {
  return typeof value === "string" && (SECTIONS as readonly string[]).includes(value);
}

/** Drop angle brackets so edited text cannot open a prompt tag. Same cap as `/shiplog entry`. */
export function sanitizeDraftText(text: string): string {
  return text.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
}

export function draftMarkdown(draft: Pick<ReleaseDraft, "bullets" | "botBullet">): string {
  const lines = ["## [Unreleased]", ""];
  for (const section of SECTIONS) {
    const items = draft.bullets.filter((b) => b.section === section);
    const botHere = section === "Changed" && draft.botBullet;
    if (!items.length && !botHere) continue;
    lines.push(`### ${section}`, "");
    for (const b of items) lines.push(`- ${b.breaking ? BREAKING_MARK : ""}${b.text} (#${b.number})`);
    if (botHere) lines.push(`- ${draft.botBullet}`);
    lines.push("");
  }
  return `${lines.join("\n").trim()}\n`;
}

function queuedPayload(job: Job): (QueuedEntry & { batch?: string }) | null {
  try {
    const e = JSON.parse(job.result ?? "");
    return e && typeof e === "object" && typeof e.title === "string" ? e : null;
  } catch {
    return null;
  }
}

function titleFor(jobs: Job[], installationId: string, repo: string, number: string): string {
  const job = jobs.find((j) => j.installationId === installationId && j.repo === repo && j.prNumber === number && j.status === "queued");
  return job ? queuedPayload(job)?.title ?? "" : "";
}

function suggest(changelogMd: string | null, markdown: string): { previousVersion: string | null; suggestedBump: Bump | null; suggestedVersion: string | null } {
  const previousVersion = latestVersion(changelogMd);
  const suggestedBump = suggestBump(markdown);
  if (!suggestedBump) return { previousVersion, suggestedBump, suggestedVersion: null };
  if (!previousVersion) {
    const first = suggestedBump === "major" ? "1.0.0" : suggestedBump === "minor" ? "0.1.0" : "0.0.1";
    return { previousVersion, suggestedBump, suggestedVersion: first };
  }
  return { previousVersion, suggestedBump, suggestedVersion: nextVersion(previousVersion, suggestedBump) };
}

/** Next-release drafts for every repo with queued PRs. Reads jobs and stored changelogs only. */
export function buildReleaseDrafts(
  jobs: Job[],
  groupBots: (installationId: string, repo: string) => boolean,
  changelogOf: (installationId: string, repo: string) => string | null,
): ReleaseDraft[] {
  return releasePreviews(jobs, groupBots).map((preview) => {
    const bullets: DraftBullet[] = preview.bullets.map((b) => {
      const title = titleFor(jobs, preview.installationId, preview.repo, b.number) || b.text;
      const section = b.section && isSection(b.section) ? b.section : classify(title) ?? "Changed";
      const text = b.explicit ? b.text : (stripPrefix(title) || title);
      return { number: b.number, url: b.url, text, section, breaking: b.breaking, edited: b.explicit, bot: b.bot };
    });
    const markdown = draftMarkdown({ bullets, botBullet: preview.botBullet });
    return {
      installationId: preview.installationId,
      repo: preview.repo,
      batch: preview.batch,
      since: preview.since,
      ...suggest(changelogOf(preview.installationId, preview.repo), markdown),
      bullets,
      botBullet: preview.botBullet,
      groupedNumbers: preview.grouped.map((e) => e.number),
      skipped: preview.skipped,
      markdown,
      changelogFiles: preview.changelogFiles,
    };
  });
}

export type DraftAction = "save" | "leaveOut" | "restore";

export type DraftEditResult = { ok: true } | { ok: false; status: number; error: string };

function dashboardSkip(job: Job): QueuedEntry | null {
  if (job.status !== "ignored") return null;
  try {
    const parsed = JSON.parse(job.result ?? "") as { excluded?: unknown; queued?: QueuedEntry };
    if (parsed?.excluded === "dashboard" && parsed.queued && typeof parsed.queued.title === "string") return parsed.queued;
  } catch { /* not a dashboard skip */ }
  return null;
}

/** Apply one dashboard edit. Caller has already checked the installation session. */
export async function applyDraftEdit(
  store: Store,
  input: { installationId: string; repo: string; number: string; action: string; text?: string; section?: string },
): Promise<DraftEditResult> {
  const { installationId, repo, number, action } = input;
  if (!installationId || !REPO.test(repo) || !PR.test(number)) return { ok: false, status: 400, error: "installationId, repo, and number are required" };
  if (action !== "save" && action !== "leaveOut" && action !== "restore") return { ok: false, status: 400, error: "Unknown action" };
  const jobs = await store.listJobs(installationId);
  const job = jobs.find((j) => j.repo === repo && j.prNumber === number && j.kind === "changelog" && (j.status === "queued" || j.status === "ignored"));
  if (!job) return { ok: false, status: 404, error: "No queued pull request with that number" };

  if (action === "save") {
    if (job.status !== "queued") return { ok: false, status: 409, error: "Only a queued pull request can be edited" };
    const payload = queuedPayload(job);
    if (!payload) return { ok: false, status: 409, error: "Queued record is unreadable" };
    const text = sanitizeDraftText(input.text ?? "");
    if (!text) return { ok: false, status: 400, error: "Bullet text is required" };
    if (!isSection(input.section)) return { ok: false, status: 400, error: "Section must be a Keep a Changelog heading" };
    await store.putJob({ ...job, result: JSON.stringify({ ...payload, entry: text, section: input.section }) });
    return { ok: true };
  }

  if (action === "leaveOut") {
    if (job.status !== "queued") return { ok: false, status: 409, error: "Only a queued pull request can be left out" };
    const payload = queuedPayload(job);
    if (!payload) return { ok: false, status: 409, error: "Queued record is unreadable" };
    await store.putJob({ ...job, status: "ignored", result: JSON.stringify({ excluded: "dashboard", queued: payload }) });
    return { ok: true };
  }

  const queued = dashboardSkip(job);
  if (!queued) return { ok: false, status: 409, error: "Only a pull request left out from the dashboard can be restored" };
  await store.putJob({ ...job, status: "queued", result: JSON.stringify(queued) });
  return { ok: true };
}

/** Replace the Unreleased block of a stored changelog with the current draft. Local demo only. */
export function writeDraftUnreleased(existing: string | null, markdown: string): string {
  const draft = markdown.trim() || "## [Unreleased]";
  const doc = existing && existing.trim() ? existing : `# Changelog\n\n${draft}\n`;
  const start = doc.indexOf("## [Unreleased]");
  if (start < 0) return `${doc.trim()}\n\n${draft}\n`;
  const afterHead = doc.indexOf("\n", start) + 1;
  const nextRel = doc.slice(afterHead).search(/^## /m);
  const rest = nextRel < 0 ? "" : doc.slice(afterHead + nextRel);
  return `${doc.slice(0, start)}${draft}\n${rest ? `\n${rest}` : ""}`;
}

/** Local fixture demo only. Off on Vercel and whenever a hosted Blob store is connected. */
export function localDemoEnabled(): boolean {
  return process.env.SHIPLOG_DEMO_RELEASE_DRAFT === "1"
    && process.env.VERCEL !== "1"
    && !process.env.BLOB_READ_WRITE_TOKEN
    && !process.env.BLOB_STORE_ID;
}
