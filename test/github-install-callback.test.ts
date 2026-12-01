import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Regression for audit finding C1: the GitHub install callback issued a session for
// any installation_id when the request carried neither a state nor a state cookie,
// and never checked that the GitHub user could access the installation.
process.env.GITHUB_APP_ID = "123";
process.env.GITHUB_CLIENT_ID = "Iv1.testclient";
process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
process.env.GITHUB_API_BASE = "https://api.github.test";
process.env.GITHUB_OAUTH_BASE = "https://github.test";
process.env.SHIPLOG_KEY_ENC = Buffer.alloc(32, 7).toString("base64");
delete process.env.GITHUB_APP_PRIVATE_KEY;
delete process.env.SHIPLOG_INSTALL_ORIGIN;

const { setStore } = await import("@/lib/store");
const { MemoryStore } = await import("@/lib/store/memory");
const { readSession, COOKIE } = await import("@/lib/session");
const { GET } = await import("@/app/api/github/install/callback/route");

const BASE = "https://shiplog.test/api/github/install/callback";
const VICTIM = "999001";
const ATTACKER = "555001";
const STATE = "st_matching_state_value";

/** GitHub fake: code "code-for:<ids>" yields a user who can access exactly those installation ids. */
function fakeGithub() {
  const calls: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    calls.push(`${init?.method ?? "GET"} ${u}`);
    if (u === "https://github.test/login/oauth/access_token") {
      const body = JSON.parse(String(init?.body ?? "{}"));
      if (body.client_id !== "Iv1.testclient" || body.client_secret !== "test-client-secret") {
        return Response.json({ error: "incorrect_client_credentials" });
      }
      const m = /^code-for:(.*)$/.exec(body.code ?? "");
      if (!m) return Response.json({ error: "bad_verification_code" });
      return Response.json({ access_token: `tok:${m[1]}`, token_type: "bearer" });
    }
    if (u.startsWith("https://api.github.test/user/installations")) {
      const auth = new Headers(init?.headers).get("authorization") ?? "";
      const m = /^Bearer tok:(.*)$/.exec(auth);
      if (!m) return Response.json({ message: "Bad credentials" }, { status: 401 });
      const ids = m[1].split(",").filter(Boolean);
      return Response.json({ total_count: ids.length, installations: ids.map((id) => ({ id: Number(id) })) });
    }
    return Response.json({ message: "unexpected" }, { status: 599 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}

function sessionFrom(res: Response): string | null {
  const set = res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie") ?? ""];
  for (const c of set) {
    const m = new RegExp(`(?:^|\\s)${COOKIE}=([^;]*)`).exec(c);
    if (m && m[1]) return readSession(decodeURIComponent(m[1]));
  }
  return null;
}

function cookieValue(res: Response, name: string): string | null {
  const set = res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie") ?? ""];
  for (const c of set) {
    const m = new RegExp(`(?:^|\\s)${name}=([^;]*)`).exec(c);
    if (m) return decodeURIComponent(m[1]);
  }
  return null;
}

let store: InstanceType<typeof MemoryStore>;

beforeEach(async () => {
  store = new MemoryStore();
  setStore(store);
  const now = new Date().toISOString();
  await store.upsertInstallation({ id: VICTIM, provider: "github", namespace: "victim-org", namespaceType: "team", status: "disconnected", createdAt: now, disconnectedAt: now, installerId: "1" });
  await store.putNotifyWebhooks(VICTIM, ["https://hooks.slack.com/services/T000/B000/SECRET"]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GitHub install callback (audit C1)", () => {
  it("rejects a request with no state and no state cookie, issues no session, writes nothing", async () => {
    fakeGithub();
    const res = await GET(new Request(`${BASE}?installation_id=${VICTIM}&setup_action=install`));
    expect(res.status).toBe(401);
    expect(sessionFrom(res)).toBeNull();
    expect((await store.getInstallation(VICTIM))?.status).toBe("disconnected");
  });

  it("rejects a state without the matching cookie", async () => {
    fakeGithub();
    const res = await GET(new Request(`${BASE}?installation_id=${VICTIM}&state=${STATE}&code=code-for:${VICTIM}`));
    expect(res.status).toBe(401);
    expect(sessionFrom(res)).toBeNull();
  });

  it("rejects a cookie without a state param", async () => {
    fakeGithub();
    const res = await GET(new Request(`${BASE}?installation_id=${VICTIM}&code=code-for:${VICTIM}`, { headers: { cookie: `shiplog_github_state=${STATE}` } }));
    expect(res.status).toBe(401);
    expect(sessionFrom(res)).toBeNull();
  });

  it("rejects a mismatched state", async () => {
    fakeGithub();
    const res = await GET(new Request(`${BASE}?installation_id=${VICTIM}&state=other&code=code-for:${VICTIM}`, { headers: { cookie: `shiplog_github_state=${STATE}` } }));
    expect(res.status).toBe(401);
    expect(sessionFrom(res)).toBeNull();
  });

  it("refuses a valid state when the GitHub user cannot access the installation (attacker started their own flow)", async () => {
    const { calls } = fakeGithub();
    const res = await GET(new Request(`${BASE}?installation_id=${VICTIM}&state=${STATE}&code=code-for:${ATTACKER}`, { headers: { cookie: `shiplog_github_state=${STATE}` } }));
    expect(res.status).toBe(403);
    expect(sessionFrom(res)).toBeNull();
    expect((await store.getInstallation(VICTIM))?.status).toBe("disconnected");
    expect(calls.some((c) => c.includes("/user/installations"))).toBe(true);
  });

  it("refuses when the OAuth code cannot be exchanged", async () => {
    fakeGithub();
    const res = await GET(new Request(`${BASE}?installation_id=${VICTIM}&state=${STATE}&code=garbage`, { headers: { cookie: `shiplog_github_state=${STATE}` } }));
    expect(res.status).toBe(401);
    expect(sessionFrom(res)).toBeNull();
  });

  it("issues a session when state matches and the user can access the installation (OAuth during install)", async () => {
    fakeGithub();
    const res = await GET(new Request(`${BASE}?installation_id=${VICTIM}&setup_action=install&state=${STATE}&code=code-for:${ATTACKER},${VICTIM}`, { headers: { cookie: `shiplog_github_state=${STATE}` } }));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`https://shiplog.test/setup?installation_id=${VICTIM}`);
    expect(sessionFrom(res)).toBe(VICTIM);
    expect(cookieValue(res, "shiplog_github_state")).toBe("");
    expect((await store.getInstallation(VICTIM))?.status).toBe("active");
  });

  it("without a code, sends the user to GitHub authorization first and issues no session", async () => {
    fakeGithub();
    const res = await GET(new Request(`${BASE}?installation_id=${VICTIM}&setup_action=install&state=${STATE}`, { headers: { cookie: `shiplog_github_state=${STATE}` } }));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.origin + loc.pathname).toBe("https://github.test/login/oauth/authorize");
    expect(loc.searchParams.get("client_id")).toBe("Iv1.testclient");
    expect(loc.searchParams.get("state")).toBe(STATE);
    expect(loc.searchParams.get("redirect_uri")).toBe(BASE);
    expect(sessionFrom(res)).toBeNull();
    expect(cookieValue(res, "shiplog_github_pending")).toBe(VICTIM);
    expect((await store.getInstallation(VICTIM))?.status).toBe("disconnected");
  });

  it("completes the two-hop flow from the pending installation cookie", async () => {
    fakeGithub();
    const res = await GET(new Request(`${BASE}?state=${STATE}&code=code-for:${VICTIM}`, { headers: { cookie: `shiplog_github_state=${STATE}; shiplog_github_pending=${VICTIM}` } }));
    expect(res.status).toBe(307);
    expect(sessionFrom(res)).toBe(VICTIM);
    expect(cookieValue(res, "shiplog_github_pending")).toBe("");
  });

  it("a forged pending cookie still needs ownership", async () => {
    fakeGithub();
    const res = await GET(new Request(`${BASE}?state=${STATE}&code=code-for:${ATTACKER}`, { headers: { cookie: `shiplog_github_state=${STATE}; shiplog_github_pending=${VICTIM}` } }));
    expect(res.status).toBe(403);
    expect(sessionFrom(res)).toBeNull();
  });

  it("fails closed with 503 when GitHub user verification is not configured", async () => {
    vi.resetModules();
    const saved = process.env.GITHUB_CLIENT_SECRET;
    delete process.env.GITHUB_CLIENT_SECRET;
    try {
      const fresh = await import("@/app/api/github/install/callback/route");
      const freshStore = await import("@/lib/store");
      freshStore.setStore(store);
      fakeGithub();
      const res = await fresh.GET(new Request(`${BASE}?installation_id=${VICTIM}&state=${STATE}&code=code-for:${VICTIM}`, { headers: { cookie: `shiplog_github_state=${STATE}` } }));
      expect(res.status).toBe(503);
      expect(sessionFrom(res)).toBeNull();
    } finally {
      process.env.GITHUB_CLIENT_SECRET = saved;
    }
  });
});
