import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** cross-spawn 7.0.x is the critical Windows command-injection advisory. The app runs on Linux; the lockfile still should not keep that range. */
function atLeast711(version: string): boolean {
  const [maj, min, pat] = version.split(".").map(Number);
  return maj > 7 || (maj === 7 && min > 1) || (maj === 7 && min === 1 && pat >= 1);
}

describe("cross-spawn override", () => {
  it("locks every copy at 7.1.1 or newer", () => {
    const lock = JSON.parse(readFileSync(join(import.meta.dirname, "..", "package-lock.json"), "utf8")) as {
      packages?: Record<string, { version?: string }>;
    };
    const versions = Object.entries(lock.packages ?? {})
      .filter(([name]) => name === "node_modules/cross-spawn" || name.endsWith("/node_modules/cross-spawn"))
      .map(([, meta]) => meta.version ?? "");
    expect(versions.length).toBeGreaterThan(0);
    for (const version of versions) expect(atLeast711(version), version).toBe(true);
  });
});
