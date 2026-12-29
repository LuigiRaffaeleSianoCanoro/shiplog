import { afterEach, describe, expect, it, vi } from "vitest";
import type { Job } from "@/lib/store";

const master = "a".repeat(64);

function queuedJob(num: string, title: string, extra: Record<string, unknown> = {}): Job {
  return {
    id: `q${num}`, deliveryId: `d${num}`, installationId: "i1", repo: "acme/web",
    prNumber: num, prUrl: `https://example.test/${num}`, kind: "changelog", mode: "cursor",
    status: "queued", createdAt: `2026-11-0${num}T10:00:00Z`,
    result: JSON.stringify({ number: num, url: `https://example.test/${num}`, title, body: "", section: null, breaking: false, batch: "release", ...extra }),
  };
}

let cookieValue: string | undefined;

async function setup() {
  vi.resetModules();
  vi.stubEnv("SHIPLOG_KEY_ENC", master);
  cookieValue = undefined;
  vi.doMock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "shiplog_inst" && cookieValue ? { value: cookieValue } : undefined) }) }));
  const { MemoryStore } = await import("@/lib/store/memory");
  const store = new MemoryStore();
  (await import("@/lib/store")).setStore(store);
  await store.upsertInstallation({ id: "i1", namespace: "acme", status: "active", createdAt: "2026-01-01" });
  await store.upsertInstallation({ id: "i2", namespace: "other", status: "active", createdAt: "2026-01-01" });
  await store.putJob(queuedJob("2", "feat: dark mode for settings"));
  await store.putJob(queuedJob("3", "fix: login loop", { section: "Fixed" }));
  await store.putJob({
    id: "skip11", deliveryId: "d11", installationId: "i1", repo: "acme/web", prNumber: "11", prUrl: "",
    kind: "changelog", mode: "cursor", status: "ignored", createdAt: "2026-11-03T10:00:00Z", result: "excluded by type chore",
  });
  const { COOKIE, signSession } = await import("@/lib/session");
  return { store, COOKIE, signSession };
}

async function post(body: Record<string, string>, cookie?: string, origin?: string) {
  cookieValue = cookie?.includes("=") ? cookie.slice(cookie.indexOf("=") + 1) : cookie;
  const { POST } = await import("@/app/api/release-draft/route");
  const form = new FormData();
  for (const [k, v] of Object.entries(body)) form.set(k, v);
  const headers = new Headers({ host: "localhost" });
  if (origin) headers.set("origin", origin);
  return POST(new Request("http://localhost/api/release-draft", { method: "POST", body: form, headers }));
}

afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock("next/headers"); vi.resetModules(); });

describe("release draft edits", () => {
  it("saves bullet text and section on the queued job", async () => {
    const { store, COOKIE, signSession } = await setup();
    const res = await post(
      { installationId: "i1", repo: "acme/web", number: "2", action: "save", text: "Dark mode on the settings page", section: "Added" },
      `${COOKIE}=${signSession("i1")}`,
    );
    expect(res.status).toBe(303);
    const job = (await store.listJobs("i1")).find((j) => j.prNumber === "2")!;
    expect(job.status).toBe("queued");
    const saved = JSON.parse(job.result ?? "{}");
    expect(saved).toMatchObject({ entry: "Dark mode on the settings page", section: "Added" });
    const { batchPrompt } = await import("@/lib/changelog");
    expect(batchPrompt("acme/web", [saved])).toContain("<entry>Dark mode on the settings page</entry>");
  });

  it("leaves a queued PR out and restores it", async () => {
    const { store, COOKIE, signSession } = await setup();
    const cookie = `${COOKIE}=${signSession("i1")}`;
    expect((await post({ installationId: "i1", repo: "acme/web", number: "3", action: "leaveOut" }, cookie)).status).toBe(303);
    const left = (await store.listJobs("i1")).find((j) => j.prNumber === "3")!;
    expect(left.status).toBe("ignored");
    expect(JSON.parse(left.result ?? "{}").excluded).toBe("dashboard");
    expect((await post({ installationId: "i1", repo: "acme/web", number: "3", action: "restore" }, cookie)).status).toBe(303);
    const back = (await store.listJobs("i1")).find((j) => j.prNumber === "3")!;
    expect(back.status).toBe("queued");
    expect(JSON.parse(back.result ?? "{}").title).toBe("fix: login loop");
  });

  it("does not restore a type skip", async () => {
    const { store, COOKIE, signSession } = await setup();
    const res = await post({ installationId: "i1", repo: "acme/web", number: "11", action: "restore" }, `${COOKIE}=${signSession("i1")}`);
    expect(res.status).toBe(409);
    expect((await store.listJobs("i1")).find((j) => j.prNumber === "11")?.status).toBe("ignored");
  });

  it("rejects a missing session, another installation, and a cross-site origin", async () => {
    const { COOKIE, signSession } = await setup();
    expect((await post({ installationId: "i1", repo: "acme/web", number: "2", action: "save", text: "Nope", section: "Added" })).status).toBe(401);
    expect((await post({ installationId: "i1", repo: "acme/web", number: "2", action: "save", text: "Nope", section: "Added" }, `${COOKIE}=${signSession("i2")}`)).status).toBe(401);
    const cross = await post(
      { installationId: "i1", repo: "acme/web", number: "2", action: "save", text: "Nope", section: "Added" },
      `${COOKIE}=${signSession("i1")}`,
      "https://evil.example",
    );
    expect(cross.status).toBe(403);
  });

  it("writes the local draft only for the fixture installation", async () => {
    const { store, COOKIE, signSession } = await setup();
    vi.stubEnv("SHIPLOG_DEMO_RELEASE_DRAFT", "1");
    vi.stubEnv("VERCEL", "");
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_STORE_ID;
    const off = await post({ installationId: "i1", repo: "acme/web", action: "applyLocal" }, `${COOKIE}=${signSession("i1")}`);
    expect(off.status).toBe(404);
    await store.upsertInstallation({ id: "demo_local", namespace: "acme", status: "active", createdAt: "2026-01-01" });
    await store.putJob({ ...queuedJob("2", "feat: dark mode for settings"), id: "demo2", installationId: "demo_local" });
    await store.putChangelog("acme/web", "# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - 2026-11-01\n");
    const res = await post({ installationId: "demo_local", repo: "acme/web", action: "applyLocal" }, `${COOKIE}=${signSession("demo_local")}`);
    expect(res.status).toBe(303);
    expect(await store.getChangelog("acme/web")).toContain("dark mode for settings");
  });

  it("strips markup from saved text", async () => {
    const { store, COOKIE, signSession } = await setup();
    await post(
      { installationId: "i1", repo: "acme/web", number: "2", action: "save", text: "Dark <b>mode</b>", section: "Added" },
      `${COOKIE}=${signSession("i1")}`,
    );
    const job = (await store.listJobs("i1")).find((j) => j.prNumber === "2")!;
    expect(JSON.parse(job.result ?? "{}").entry).toBe("Dark bmode/b");
  });
});
