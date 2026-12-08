import { env } from "./env";

const base = () => (env.installOrigin || "").replace(/\/$/, "");

/** Origin App install entry (primary). */
export function originInstallStartUrl() {
  const b = base();
  return b ? `${b}/api/install/start` : "/api/install/start";
}

/** GitHub App install entry (optional second provider). */
export function githubInstallStartUrl() {
  const b = base();
  return b ? `${b}/api/github/install/start` : "/api/github/install/start";
}

/** Setup-page GitHub link. Null when the App is not configured, because the route would answer 503. */
export function githubInstallCta(configured: boolean): string | null {
  if (!configured) return null;
  return githubInstallStartUrl();
}
