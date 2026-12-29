import type { ReleaseDraft } from "@/lib/release-draft";
import { ReleaseDraftEditor } from "./ReleaseDraftEditor";

/** Who may start a manual flush for an installation: only its own install session, and only with a Cursor key. */
export type FlushAccess = { kind: "ready"; keyLast4: string } | { kind: "no_key" } | null;

export interface FlushNotice { status: string; repo: string; prs?: number; runs?: number; failed?: number }

const runs = (n: number) => `${n} agent run${n === 1 ? "" : "s"}`;

function noticeText(n: FlushNotice): { text: string; ok: boolean } | null {
  switch (n.status) {
    case "launched": return n.failed
      ? { ok: false, text: `Started ${runs(n.runs ?? 1)} for ${n.repo}, but ${n.failed} changelog file${n.failed === 1 ? "" : "s"} failed to start. Those PRs stay queued for the failed file${n.failed === 1 ? "" : "s"}; try again.` }
      : { ok: true, text: `Started ${runs(n.runs ?? 1)} for ${n.prs ?? 0} queued PR${n.prs === 1 ? "" : "s"} in ${n.repo}. A changelog PR will follow.` };
    case "empty": return { ok: true, text: `Nothing is queued for ${n.repo} any more. Another run may already have picked it up.` };
    case "no_key": return { ok: false, text: `${n.repo} needs a Cursor key before a batch can run.` };
    case "busy": return { ok: true, text: `Another run is already starting for ${n.repo}. Refresh in a minute to see it under Recent jobs.` };
    case "failed": return { ok: false, text: `The agent launch for ${n.repo} failed. The PRs are still queued; check the Cursor key and try again.` };
    default: return null;
  }
}

function draftNotice(status: string | undefined, repo: string | undefined): string | null {
  if (!status || !repo) return null;
  if (status === "saved") return `Saved the draft for ${repo}.`;
  if (status === "left-out") return `Left a pull request out of ${repo}.`;
  if (status === "restored") return `Restored a pull request in ${repo}.`;
  if (status === "written") return `Wrote the draft to the local changelog for ${repo}.`;
  return null;
}

/** Next release draft: included bullets, left-out reasons, and session-only edits before the batch runs. */
export function ReleasePreview({
  drafts, flushAccess = () => null, notice, canEdit = () => false, draftStatus, draftRepo, localDemo = false,
}: {
  drafts: ReleaseDraft[];
  flushAccess?: (installationId: string) => FlushAccess;
  notice?: FlushNotice | null;
  canEdit?: (installationId: string) => boolean;
  draftStatus?: string;
  draftRepo?: string;
  localDemo?: boolean;
}) {
  const n = notice ? noticeText(notice) : null;
  const saved = draftNotice(draftStatus, draftRepo);
  if (!drafts.length && !n && !saved) return null;
  return (
    <div className="panel fade-up d2" id="release-preview">
      <h3>Next release</h3>
      {n && <p className={n.ok ? "rp-notice" : "rp-notice off"} role="status">{n.text}</p>}
      {saved && <p className="rp-notice" role="status">{saved}</p>}
      {drafts.map((d) => {
        const left = d.groupedNumbers.length + d.skipped.length;
        const count = d.bullets.length + d.groupedNumbers.length;
        const access = flushAccess(d.installationId);
        const agentRuns = d.changelogFiles.length;
        const editable = canEdit(d.installationId);
        return (
          <section key={`${d.installationId}/${d.repo}`} className="rp-repo">
            <div className="rp-head">
              <strong>{d.repo}</strong>
              {d.suggestedVersion && <span className="rd-version">v{d.suggestedVersion}</span>}
              <span className="muted">{d.batch === "daily" ? "daily batch" : "waits for /shiplog release"}</span>
              <span className="muted">{count} queued PR{count === 1 ? "" : "s"} since {d.since.slice(0, 10)}</span>
            </div>
            <div className="rd-layout">
              <div>
                <ReleaseDraftEditor installationId={d.installationId} repo={d.repo} bullets={d.bullets} botBullet={d.botBullet} canEdit={editable} />
              </div>
              <aside className="rd-side">
                {left > 0 && (
                  <div className="rp-left">
                    <p><strong>Left out of the changelog, and why</strong></p>
                    <ul>
                      {d.groupedNumbers.length > 0 && <li>{d.groupedNumbers.length} bot PR{d.groupedNumbers.length === 1 ? "" : "s"} grouped into one bullet: {d.groupedNumbers.map((n) => `#${n}`).join(", ")}</li>}
                      {d.skipped.map((s, i) => (
                        <li key={`${s.number}-${i}`}>
                          #{s.number}: {s.reason}
                          {editable && s.reason === "dashboard" && (
                            <form method="post" action="/api/release-draft" className="rd-restore">
                              <input type="hidden" name="installationId" value={d.installationId} />
                              <input type="hidden" name="repo" value={d.repo} />
                              <input type="hidden" name="number" value={s.number} />
                              <input type="hidden" name="action" value="restore" />
                              <button type="submit" className="rd-text-btn">Restore</button>
                            </form>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <pre className="rd-markdown">{d.markdown}</pre>
                {localDemo && editable && (
                  <form method="post" action="/api/release-draft" className="rd-apply">
                    <input type="hidden" name="installationId" value={d.installationId} />
                    <input type="hidden" name="repo" value={d.repo} />
                    <input type="hidden" name="action" value="applyLocal" />
                    <button type="submit" className="btn sm">Write draft to changelog</button>
                  </form>
                )}
              </aside>
            </div>
            {access?.kind === "ready" && (
              <details className="rp-flush">
                <summary className="btn">Run batch now</summary>
                <form method="post" action="/api/batch/flush">
                  <input type="hidden" name="installationId" value={d.installationId} />
                  <input type="hidden" name="repo" value={d.repo} />
                  <p>
                    Starts {runs(agentRuns)} on your Cursor key (•••• {access.keyLast4}) to add these {count} PR{count === 1 ? "" : "s"} under <code>[Unreleased]</code>
                    {agentRuns > 1 ? `, one per changelog file` : ""}. No version is cut; comment <code>/shiplog release vX.Y.Z</code> for that.
                  </p>
                  <button type="submit" className="btn primary sm">Start {runs(agentRuns)}</button>
                </form>
              </details>
            )}
            {access?.kind === "no_key" && <p className="muted rp-note">Add a Cursor key on the setup page to run this batch now. Without a key, Shiplog posts a ready-to-run prompt once the queue goes stale.</p>}
          </section>
        );
      })}
    </div>
  );
}
