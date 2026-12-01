import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getStore } from "@/lib/store";
import { COOKIE, signSession } from "@/lib/session";
import { getGithubInstallationInfo, githubConfigured } from "@/lib/github";
import {
  githubAuthorizeUrl,
  githubExchangeUserCode,
  githubUserAuthConfigured,
  githubUserCanAccessInstallation,
} from "@/lib/github-user";
import { trackInstallationCreated } from "@/lib/analytics/track";

export const runtime = "nodejs";

const STATE_COOKIE = "shiplog_github_state";
const PENDING_COOKIE = "shiplog_github_pending";
const COOKIE_PATH = "/api/github/install";

function readCookie(req: Request, name: string): string | undefined {
  const m = req.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  if (!m) return undefined;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return undefined;
  }
}

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * GitHub redirects here after install (Setup URL, or Callback URL when the App requests
 * user authorization during installation), and after the user OAuth step we start below.
 *
 * A session is issued only when BOTH hold:
 *  1. `state` matches the `shiplog_github_state` cookie set by /api/github/install/start (always required);
 *  2. the GitHub user who completed OAuth can access the installation (GET /user/installations).
 * Nothing is written to the store before both checks pass.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!env.githubAppId) return NextResponse.json({ error: "GITHUB_APP_ID is not configured yet" }, { status: 503 });
  if (!githubUserAuthConfigured()) {
    return NextResponse.json({ error: "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET are required to verify GitHub installs" }, { status: 503 });
  }

  const state = url.searchParams.get("state");
  const expected = readCookie(req, STATE_COOKIE);
  if (!state || !expected || !sameSecret(state, expected)) {
    return NextResponse.json({ error: "state mismatch (start the install again from Shiplog: /api/github/install/start)" }, { status: 401 });
  }

  const installationId = url.searchParams.get("installation_id") || readCookie(req, PENDING_COOKIE);
  if (!installationId || !/^\d{1,20}$/.test(installationId)) {
    return NextResponse.json({ error: "missing installation_id" }, { status: 400 });
  }

  const redirectUri = `${url.origin}${COOKIE_PATH}/callback`;
  const code = url.searchParams.get("code");
  if (!code) {
    // Setup URL hop: prove who the GitHub user is before trusting installation_id.
    const res = NextResponse.redirect(githubAuthorizeUrl(state, redirectUri));
    res.cookies.set(PENDING_COOKIE, installationId, {
      httpOnly: true,
      secure: url.protocol === "https:",
      sameSite: "lax",
      path: COOKIE_PATH,
      maxAge: 900,
    });
    return res;
  }

  let allowed = false;
  try {
    const userToken = await githubExchangeUserCode(code, redirectUri);
    if (!userToken) {
      return NextResponse.json({ error: "GitHub authorization failed (start the install again from Shiplog)" }, { status: 401 });
    }
    allowed = await githubUserCanAccessInstallation(userToken, installationId);
  } catch (e) {
    console.error("[shiplog] github user verification failed:", (e as Error).message);
    return NextResponse.json({ error: "could not verify the GitHub installation, try again" }, { status: 502 });
  }
  if (!allowed) {
    return NextResponse.json({ error: "your GitHub account cannot access this installation" }, { status: 403 });
  }

  const store = getStore();
  const existing = await store.getInstallation(installationId);
  let namespace = existing?.namespace || "";
  let namespaceType = existing?.namespaceType ?? null;
  let installerId = existing?.installerId ?? null;
  if ((!namespace || !namespaceType) && githubConfigured()) {
    try {
      const info = await getGithubInstallationInfo(installationId);
      namespace = namespace || info.namespace;
      namespaceType = namespaceType ?? info.namespaceType;
      installerId = installerId ?? info.installerId;
    } catch (e) {
      console.error("[shiplog] github installation lookup failed:", (e as Error).message);
    }
  }

  await store.upsertInstallation({
    ...existing,
    id: installationId,
    provider: "github",
    namespace,
    namespaceType,
    status: "active",
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    disconnectedAt: null,
    installerId,
  });

  if (!existing || existing.status !== "active") {
    await trackInstallationCreated("github", installationId);
  }

  const res = NextResponse.redirect(new URL(`/setup?installation_id=${encodeURIComponent(installationId)}`, url.origin));
  res.cookies.set(COOKIE, signSession(installationId), {
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 3600,
  });
  res.cookies.set(STATE_COOKIE, "", { path: COOKIE_PATH, maxAge: 0 });
  res.cookies.set(PENDING_COOKIE, "", { path: COOKIE_PATH, maxAge: 0 });
  return res;
}
