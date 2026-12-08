import { afterEach, describe, expect, it, vi } from "vitest";

const saved = process.env.SHIPLOG_INSTALL_ORIGIN;

afterEach(() => {
  if (saved === undefined) delete process.env.SHIPLOG_INSTALL_ORIGIN;
  else process.env.SHIPLOG_INSTALL_ORIGIN = saved;
  vi.resetModules();
});

async function cta(configured: boolean) {
  vi.resetModules();
  const { githubInstallCta } = await import("@/lib/install-paths");
  return githubInstallCta(configured);
}

describe("githubInstallCta", () => {
  it("returns null when the GitHub App is not configured", async () => {
    delete process.env.SHIPLOG_INSTALL_ORIGIN;
    expect(await cta(false)).toBeNull();
  });

  it("stays on this host when no install origin is set", async () => {
    delete process.env.SHIPLOG_INSTALL_ORIGIN;
    expect(await cta(true)).toBe("/api/github/install/start");
  });

  it("uses the host the GitHub App callback is registered on", async () => {
    process.env.SHIPLOG_INSTALL_ORIGIN = "https://reg.test/";
    expect(await cta(true)).toBe("https://reg.test/api/github/install/start");
  });
});
