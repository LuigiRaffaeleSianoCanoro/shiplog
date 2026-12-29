import { describe, expect, it } from "vitest";
import type { Job } from "@/lib/store";
import { buildReleaseDrafts, draftMarkdown, localDemoEnabled, sanitizeDraftText, skipReason, writeDraftUnreleased } from "@/lib/release-draft";
import { skippedSince } from "@/lib/release-preview";

let n = 0;
function job(p: Partial<Job> & { at: string }): Job {
  const { at, ...rest } = p;
  return { id: `j${++n}`, deliveryId: `d${n}`, installationId: "i1", repo: "acme/web", prNumber: "", prUrl: "", kind: "changelog", mode: "cursor", status: "done", createdAt: at, ...rest };
}
const queued = (num: string, title: string, at: string, extra: Record<string, unknown> = {}, repo = "acme/web") =>
  job({ at, repo, prNumber: num, prUrl: `https://example.test/${num}`, status: "queued", result: JSON.stringify({ number: num, url: `https://example.test/${num}`, title, body: "", section: null, breaking: false, batch: "release", ...extra }) });

const changelog = `# Changelog

## [Unreleased]

## [1.0.0] - 2026-11-01

### Added
- First public changelog (#1)
`;

const jobs: Job[] = [
  job({ at: "2026-11-01T10:00:00Z", kind: "release", status: "done", prNumber: "9" }),
  queued("10", "feat: dark mode for settings", "2026-11-02T10:00:00Z"),
  job({ at: "2026-11-03T10:00:00Z", prNumber: "11", status: "ignored", result: "excluded by type chore" }),
  queued("12", "chore(deps): bump next from 16.4.2 to 16.4.5", "2026-11-04T10:00:00Z", { bot: true }),
  queued("13", "fix: login loop", "2026-11-05T10:00:00Z", { section: "Fixed", entry: "Login no longer loops on Safari", breaking: true }),
  queued("14", "chore(deps): bump zod from 3.1.0 to 3.2.0", "2026-11-06T10:00:00Z", { bot: true }),
];

describe("release draft", () => {
  it("groups included bullets, suggests the next version, and lists left-out reasons", () => {
    const [draft] = buildReleaseDrafts(jobs, () => true, () => changelog);
    expect(draft.repo).toBe("acme/web");
    expect(draft.previousVersion).toBe("1.0.0");
    expect(draft.suggestedBump).toBe("major");
    expect(draft.suggestedVersion).toBe("2.0.0");
    expect(draft.bullets.map((b) => [b.number, b.section, b.text, b.breaking, b.edited])).toEqual([
      ["10", "Added", "dark mode for settings", false, false],
      ["13", "Fixed", "Login no longer loops on Safari", true, true],
    ]);
    expect(draft.botBullet).toBe("Dependency updates: next 16.4.5 (#12), zod 3.2.0 (#14)");
    expect(draft.skipped).toEqual([{ number: "11", reason: "type chore" }]);
    expect(draft.markdown).toContain("### Added");
    expect(draft.markdown).toContain("- dark mode for settings (#10)");
    expect(draft.markdown).toContain("- **BREAKING:** Login no longer loops on Safari (#13)");
    expect(draft.markdown).toContain("- Dependency updates: next 16.4.5 (#12), zod 3.2.0 (#14)");
    expect(draft.markdown).not.toContain("#11");
  });

  it("a patch-only draft suggests a patch bump", () => {
    const onlyFix = [queued("20", "fix: timeout", "2026-11-02T10:00:00Z", { section: "Fixed" })];
    const [draft] = buildReleaseDrafts(onlyFix, () => false, () => changelog);
    expect(draft.suggestedBump).toBe("patch");
    expect(draft.suggestedVersion).toBe("1.0.1");
  });

  it("strips markup from edited text and caps the length", () => {
    expect(sanitizeDraftText("  Hello <script>alert(1)</script>  ")).toBe("Hello scriptalert(1)/script");
    expect(sanitizeDraftText("x".repeat(240)).length).toBe(200);
    expect(sanitizeDraftText("   ")).toBe("");
  });

  it("reads dashboard skip reasons and keeps the original payload restorable", () => {
    const payload = { excluded: "dashboard", entry: { number: "10", title: "feat: dark mode for settings" } };
    expect(skipReason(JSON.stringify(payload))).toBe("dashboard");
    expect(skipReason("excluded by label no-changelog")).toBe("label no-changelog");
    const skipped = job({ at: "2026-11-07T10:00:00Z", prNumber: "10", status: "ignored", result: JSON.stringify(payload) });
    expect(skippedSince([...jobs, skipped], "acme/web")).toEqual([
      { number: "11", reason: "type chore" },
      { number: "10", reason: "dashboard" },
    ]);
  });

  it("replaces only the Unreleased block when writing a local draft", () => {
    const next = writeDraftUnreleased(changelog, "## [Unreleased]\n\n### Added\n\n- Dark mode (#10)\n");
    expect(next).toContain("### Added\n\n- Dark mode (#10)");
    expect(next).toContain("## [1.0.0] - 2026-11-01");
    expect(next).toContain("- First public changelog (#1)");
    expect(next.indexOf("## [Unreleased]")).toBeLessThan(next.indexOf("## [1.0.0]"));
  });

  it("the local demo stays off unless the flag is set and no hosted store is connected", () => {
    const prev = {
      flag: process.env.SHIPLOG_DEMO_RELEASE_DRAFT,
      vercel: process.env.VERCEL,
      blob: process.env.BLOB_READ_WRITE_TOKEN,
      store: process.env.BLOB_STORE_ID,
    };
    const restore = (name: string, value: string | undefined) => { if (value === undefined) delete process.env[name]; else process.env[name] = value; };
    delete process.env.SHIPLOG_DEMO_RELEASE_DRAFT;
    expect(localDemoEnabled()).toBe(false);
    process.env.SHIPLOG_DEMO_RELEASE_DRAFT = "1";
    delete process.env.VERCEL;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_STORE_ID;
    expect(localDemoEnabled()).toBe(true);
    process.env.VERCEL = "1";
    expect(localDemoEnabled()).toBe(false);
    delete process.env.VERCEL;
    process.env.BLOB_READ_WRITE_TOKEN = "token";
    expect(localDemoEnabled()).toBe(false);
    delete process.env.BLOB_READ_WRITE_TOKEN;
    process.env.BLOB_STORE_ID = "store";
    expect(localDemoEnabled()).toBe(false);
    restore("SHIPLOG_DEMO_RELEASE_DRAFT", prev.flag);
    restore("VERCEL", prev.vercel);
    restore("BLOB_READ_WRITE_TOKEN", prev.blob);
    restore("BLOB_STORE_ID", prev.store);
  });

  it("draftMarkdown omits empty sections", () => {
    const md = draftMarkdown({
      bullets: [{ number: "1", url: "https://example.test/1", text: "Safer cookies", section: "Security", breaking: false, edited: true, bot: false }],
      botBullet: null,
    });
    expect(md).toContain("### Security");
    expect(md).not.toContain("### Added");
  });
});
