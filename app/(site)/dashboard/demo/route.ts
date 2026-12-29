import { NextResponse } from "next/server";
import { localDemoEnabled } from "@/lib/release-draft";
import { DEMO_INSTALLATION_ID, seedReleaseDraftDemo } from "@/lib/demo-release-draft";
import { getStore } from "@/lib/store";
import { COOKIE, signSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Local fixture entry: seed the file store, set the install session, open the dashboard draft. */
export async function GET() {
  if (!localDemoEnabled()) return new NextResponse(null, { status: 404 });
  await seedReleaseDraftDemo(getStore());
  // Relative redirect keeps the session cookie on the same host the browser opened (127.0.0.1 or localhost).
  const res = new NextResponse(null, { status: 303, headers: { location: `/dashboard?installation_id=${DEMO_INSTALLATION_ID}` } });
  res.cookies.set(COOKIE, signSession(DEMO_INSTALLATION_ID, 8 * 3600), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 8 * 3600,
  });
  res.headers.set("cache-control", "no-store");
  return res;
}
