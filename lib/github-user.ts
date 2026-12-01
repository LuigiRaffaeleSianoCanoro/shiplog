import { env } from "./env";

/** True when the GitHub App OAuth client is configured (needed to verify install ownership). */
export const githubUserAuthConfigured = () => Boolean(env.githubClientId && env.githubClientSecret);

/** GitHub authorize URL for the App's user OAuth. No scopes: GitHub App user tokens use the App's permissions. */
export function githubAuthorizeUrl(state: string, redirectUri: string) {
  const u = new URL(`${env.githubOauthBase}/login/oauth/authorize`);
  u.searchParams.set("client_id", env.githubClientId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  return u.toString();
}

/** Exchange an OAuth code for a user access token. Returns null when GitHub refuses the code. */
export async function githubExchangeUserCode(code: string, redirectUri: string): Promise<string | null> {
  const r = await fetch(`${env.githubOauthBase}/login/oauth/access_token`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: env.githubClientId, client_secret: env.githubClientSecret, code, redirect_uri: redirectUri }),
    cache: "no-store",
  });
  if (!r.ok) return null;
  const j = (await r.json().catch(() => null)) as { access_token?: string } | null;
  return typeof j?.access_token === "string" && j.access_token ? j.access_token : null;
}

const MAX_PAGES = 10;

/**
 * Whether the user behind `userToken` can access `installationId` of this GitHub App.
 * GET /user/installations lists only installations of this App the user has explicit access to.
 */
export async function githubUserCanAccessInstallation(userToken: string, installationId: string): Promise<boolean> {
  const api = env.githubApi.replace(/\/+$/, "");
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await fetch(`${api}/user/installations?per_page=100&page=${page}`, {
      headers: { Authorization: `Bearer ${userToken}`, Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
    if (!r.ok) return false;
    const j = (await r.json().catch(() => null)) as { installations?: { id?: number | string }[] } | null;
    const list = j?.installations ?? [];
    if (list.some((i) => String(i.id) === installationId)) return true;
    if (list.length < 100) return false;
  }
  return false;
}
