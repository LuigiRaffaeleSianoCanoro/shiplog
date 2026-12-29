import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getStore } from "@/lib/store";
import { COOKIE, readSession } from "@/lib/session";
import { applyDraftEdit, buildReleaseDrafts, localDemoEnabled, writeDraftUnreleased } from "@/lib/release-draft";
import { DEMO_INSTALLATION_ID, DEMO_REPO_SLUG } from "@/lib/demo-release-draft";
import { persistChangelog } from "@/lib/changelog-invalidate";
import { DEFAULT_CONFIG } from "@/lib/config";
import { loadRepoConfig } from "@/lib/repo-config";

export const runtime = "nodejs";

function sameSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin === null) return true;
  if (origin === "null") return false;
  const configured = process.env.SHIPLOG_INSTALL_ORIGIN?.replace(/\/+$/, "");
  if (configured && origin === configured) return true;
  try { return new URL(origin).host === (req.headers.get("host") ?? new URL(req.url).host); } catch { return false; }
}

function redirect(installationId: string, repo: string, notice?: string) {
  const q = new URLSearchParams({ installation_id: installationId, repo });
  if (notice) q.set("draft", notice);
  return new Response(null, { status: 303, headers: { location: `/dashboard?${q}#release-preview`, "cache-control": "no-store" } });
}

/** Session-only edits to the next release draft. The operator token cannot change another installer's queue. */
export async function POST(req: Request) {
  if (!sameSite(req)) return NextResponse.json({ error: "cross-site request refused" }, { status: 403 });
  const form = await req.formData().catch(() => null);
  const installationId = String(form?.get("installationId") ?? "");
  const repo = String(form?.get("repo") ?? "");
  const number = String(form?.get("number") ?? "");
  const action = String(form?.get("action") ?? "");
  if (!installationId || !repo) return NextResponse.json({ error: "installationId and repo are required" }, { status: 400 });
  if (readSession((await cookies()).get(COOKIE)?.value) !== installationId) {
    return NextResponse.json({ error: "Open the dashboard from your Shiplog install link (session expired)." }, { status: 401 });
  }
  const store = getStore();
  const inst = await store.getInstallation(installationId);
  if (!inst || inst.status !== "active") return NextResponse.json({ error: "Unknown or disconnected installation" }, { status: 404 });

  if (action === "applyLocal") {
    if (!localDemoEnabled() || installationId !== DEMO_INSTALLATION_ID) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(repo)) return NextResponse.json({ error: "repo is required" }, { status: 400 });
    const jobs = await store.listJobs(installationId);
    const demoGroup = repo === DEMO_REPO_SLUG;
    const cfg = demoGroup ? DEFAULT_CONFIG : await loadRepoConfig(installationId, repo).catch(() => DEFAULT_CONFIG);
    const changelog = await store.getChangelog(repo);
    const draft = buildReleaseDrafts(jobs, () => demoGroup || cfg.groupBots, () => changelog).find((d) => d.repo === repo);
    if (!draft) return NextResponse.json({ error: "Nothing queued for that repo" }, { status: 404 });
    await persistChangelog(store, repo, writeDraftUnreleased(changelog, draft.markdown));
    return redirect(installationId, repo, "written");
  }

  const result = await applyDraftEdit(store, {
    installationId, repo, number, action,
    text: String(form?.get("text") ?? ""),
    section: String(form?.get("section") ?? ""),
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return redirect(installationId, repo, action === "save" ? "saved" : action === "leaveOut" ? "left-out" : "restored");
}
