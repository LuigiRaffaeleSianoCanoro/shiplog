import { afterEach, describe, expect, it, vi } from "vitest";

// Regression for audit finding M1: notify webhooks accepted internal destinations
// (cloud metadata, loopback, RFC 1918, IPv6 loopback) and fetch followed redirects.
vi.mock("node:dns", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:dns")>();
  const table: Record<string, { address: string; family: number }[]> = {
    "rebind.example.com": [{ address: "10.1.2.3", family: 4 }],
    "mixed.example.com": [{ address: "93.184.216.34", family: 4 }, { address: "::1", family: 6 }],
    "public.example.com": [{ address: "93.184.216.34", family: 4 }],
  };
  return {
    ...actual,
    promises: {
      ...actual.promises,
      lookup: async (host: string) => {
        const hit = table[host];
        if (!hit) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: "ENOTFOUND" });
        return hit;
      },
    },
  };
});

const { isValidNotifyWebhookUrl, notifyWebhooks } = await import("@/lib/notify");

const payload = { event: "changelog_entry" as const, repo: "o/r", prNumber: "1", prUrl: "", detail: "x" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.SHIPLOG_ALLOW_HTTP_NOTIFY;
});

describe("notify webhook SSRF guard (audit M1)", () => {
  const blocked = [
    "https://169.254.169.254/latest/meta-data/",
    "https://127.0.0.1:8080/",
    "https://127.1.2.3/",
    "https://localhost/",
    "https://app.localhost/",
    "https://10.0.0.5/admin",
    "https://172.16.0.1/",
    "https://172.31.255.255/",
    "https://192.168.1.1/",
    "https://100.64.0.1/",
    "https://0.0.0.0/",
    "https://[::1]/",
    "https://[::]/",
    "https://[fe80::1]/",
    "https://[fd00::1]/",
    "https://[::ffff:127.0.0.1]/",
    "https://[::ffff:a9fe:a9fe]/",
    "https://2130706433/",
    "https://0x7f.0.0.1/",
    "https://metadata.google.internal/computeMetadata/v1/",
    "https://printer.local/",
    "https://224.0.0.1/",
    "https://255.255.255.255/",
  ];
  for (const u of blocked) {
    it(`rejects ${u}`, () => {
      expect(isValidNotifyWebhookUrl(u)).toBe(false);
    });
  }

  it("still accepts public HTTPS endpoints", () => {
    expect(isValidNotifyWebhookUrl("https://hooks.slack.com/services/T/B/x")).toBe(true);
    expect(isValidNotifyWebhookUrl("https://discord.com/api/webhooks/1/abc")).toBe(true);
    expect(isValidNotifyWebhookUrl("https://93.184.216.34/hook")).toBe(true);
    expect(isValidNotifyWebhookUrl("https://172.32.0.1/hook")).toBe(true);
  });

  it("keeps the e2e loopback exception behind SHIPLOG_ALLOW_HTTP_NOTIFY", () => {
    process.env.SHIPLOG_ALLOW_HTTP_NOTIFY = "true";
    expect(isValidNotifyWebhookUrl("http://127.0.0.1:4567/notify/capture")).toBe(true);
  });

  it("does not deliver when the hostname resolves to a private address", async () => {
    const f = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", f);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await notifyWebhooks(["https://rebind.example.com/hook", "https://mixed.example.com/hook"], payload);
    expect(f).not.toHaveBeenCalled();
  });

  it("delivers to a hostname that resolves publicly, without following redirects", async () => {
    const f = vi.fn(async (_u: RequestInfo | URL, _init?: RequestInit) => new Response("ok"));
    vi.stubGlobal("fetch", f);
    vi.spyOn(console, "info").mockImplementation(() => {});
    await notifyWebhooks(["https://public.example.com/hook"], payload);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][1]?.redirect).toBe("manual");
  });

  it("treats a redirect response as a failed, non-retried delivery", async () => {
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { location: "https://169.254.169.254/" } }));
    vi.stubGlobal("fetch", f);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await notifyWebhooks(["https://public.example.com/hook"], payload);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
