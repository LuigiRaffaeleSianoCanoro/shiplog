/** Treat empty or "REPLACE_ME…" placeholders as unset. */
const unset = (v?: string) => (!v || /^REPLACE/i.test(v) ? "" : v);

/** Central, typed access to configuration. Never log values from here. */
export const env = {
  /** "cursor" (production default) or "neon" (test mode: draft via Neon AI Gateway). */
  llmProvider: (process.env.SHIPLOG_LLM_PROVIDER ?? "cursor") as "cursor" | "neon",
  /** BYOK key collection is behind a flag until Cursor confirms policy (FAB-80). */
  byokEnabled: process.env.SHIPLOG_BYOK_ENABLED !== "false",
  encKey: process.env.SHIPLOG_KEY_ENC ?? "",
  originAppId: unset(process.env.ORIGIN_APP_ID),
  originPrivateKey: unset(process.env.ORIGIN_APP_PRIVATE_KEY).replace(/\\n/g, "\n"),
  githubAppId: unset(process.env.GITHUB_APP_ID),
  githubAppPrivateKey: unset(process.env.GITHUB_APP_PRIVATE_KEY).replace(/\\n/g, "\n"),
  githubWebhookSecret: unset(process.env.GITHUB_WEBHOOK_SECRET),
  /** GitHub App OAuth client. Required to verify that the installing user can access the installation. */
  githubClientId: unset(process.env.GITHUB_CLIENT_ID),
  githubClientSecret: unset(process.env.GITHUB_CLIENT_SECRET),
  /** Override for local e2e mocks (default GitHub web host for OAuth). */
  githubOauthBase: (process.env.GITHUB_OAUTH_BASE ?? "https://github.com").replace(/\/+$/, ""),
  originApi: process.env.ORIGIN_API_BASE ?? "https://api.cursor.com/v1/origin",
  /** Override for local e2e mocks (default GitHub REST host). */
  githubApi: process.env.GITHUB_API_BASE ?? "https://api.github.com",
  cursorApi: process.env.CURSOR_API_BASE ?? "https://api.cursor.com",
  neonBase: process.env.NEON_AI_GATEWAY_BASE_URL ?? "",
  neonToken: process.env.NEON_AI_GATEWAY_TOKEN ?? "",
  neonModel: process.env.SHIPLOG_NEON_MODEL ?? "claude-opus-5-5",
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  /** Skip signature verification ONLY for local tests. Refused in production. */
  insecureWebhooks: process.env.SHIPLOG_INSECURE_WEBHOOKS === "true" && process.env.NODE_ENV !== "production",
  /** Canonical origin whose /api/install/callback is registered in the Origin app's installationRedirectUris.
   *  Installs started on any other host (custom domain, preview) are bounced here first. */
  installOrigin: unset(process.env.SHIPLOG_INSTALL_ORIGIN).replace(/\/+$/, ""),
  dashboardToken: process.env.SHIPLOG_DASHBOARD_TOKEN ?? "",
};
