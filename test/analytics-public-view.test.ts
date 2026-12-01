import { afterEach, describe, expect, it, vi } from "vitest";

// Regression for audit finding M7: schedulePublicChangelogViewed called headers() inside after().
// Next.js forbids that while rendering a page ("used `headers()` inside `after()`"), so the
// public changelog view event was never sent (11 errors per e2e run).
const pending: (() => unknown)[] = [];
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: (fn: () => unknown) => void pending.push(fn) };
});
vi.mock("next/headers", () => ({
  headers: async () => {
    throw new Error("Route /[namespace]/[repo] used `headers()` inside `after()` while rendering. This is not supported.");
  },
}));

const { setAnalyticsSinkForTests, resetAnalyticsForTests } = await import("@/lib/analytics/server");
const { AnalyticsEvents } = await import("@/lib/analytics/events");
const { schedulePublicChangelogViewed } = await import("@/lib/analytics/track");

afterEach(() => {
  pending.length = 0;
  resetAnalyticsForTests();
});

describe("public changelog view analytics (audit M7)", () => {
  it("records the view after the response without touching headers()", async () => {
    const capture = vi.fn();
    setAnalyticsSinkForTests({ capture, captureException: vi.fn(), flush: async () => {}, shutdown: async () => {} });
    schedulePublicChangelogViewed("luigi/demo");
    expect(capture).not.toHaveBeenCalled();
    while (pending.length) await pending.shift()!();
    expect(capture).toHaveBeenCalledWith(AnalyticsEvents.publicChangelogViewed, expect.objectContaining({ repo: "luigi/demo" }));
  });

  it("does not claim a bot verdict when the user agent is unknown", async () => {
    const capture = vi.fn();
    setAnalyticsSinkForTests({ capture, captureException: vi.fn(), flush: async () => {}, shutdown: async () => {} });
    schedulePublicChangelogViewed("luigi/demo");
    while (pending.length) await pending.shift()!();
    const props = capture.mock.calls.find((c) => c[0] === AnalyticsEvents.publicChangelogViewed)?.[1];
    expect(props).toBeDefined();
    expect(props).not.toHaveProperty("is_bot");
  });
});
