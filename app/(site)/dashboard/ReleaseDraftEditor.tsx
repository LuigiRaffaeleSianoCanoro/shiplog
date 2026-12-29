import { SECTIONS } from "@/lib/changelog";
import type { DraftBullet } from "@/lib/release-draft";

function BulletText({ text, number, breaking }: { text: string; number: string; breaking: boolean }) {
  return (
    <span className="rd-row-text">
      {breaking && <span className="pill off">breaking</span>}
      {breaking ? " " : null}
      {text} #{number}
    </span>
  );
}

/** Included bullets. Opening a row shows the editor and Leave out. No modal. */
export function ReleaseDraftEditor({
  installationId, repo, bullets, botBullet, canEdit,
}: {
  installationId: string; repo: string; bullets: DraftBullet[]; botBullet: string | null; canEdit: boolean;
}) {
  const sections = SECTIONS.filter((section) => bullets.some((b) => b.section === section) || (section === "Changed" && botBullet));
  return (
    <div className="rd-sections">
      {sections.map((section) => (
        <section key={section} className="rd-section">
          <h4>{section}</h4>
          <ul>
            {bullets.filter((b) => b.section === section).map((b) => (
              <li key={b.number}>
                {canEdit ? (
                  <details className="rd-item">
                    <summary className="rd-row">
                      <BulletText text={b.text} number={b.number} breaking={b.breaking} />
                      <span className="rd-chevron" aria-hidden="true">›</span>
                    </summary>
                    <form method="post" action="/api/release-draft" className="rd-edit">
                      <input type="hidden" name="installationId" value={installationId} />
                      <input type="hidden" name="repo" value={repo} />
                      <input type="hidden" name="number" value={b.number} />
                      <input type="hidden" name="action" value="save" />
                      <label className="rd-label" htmlFor={`draft-text-${repo}-${b.number}`}>Bullet</label>
                      <input id={`draft-text-${repo}-${b.number}`} className="key" name="text" defaultValue={b.text} maxLength={200} required />
                      <label className="rd-label" htmlFor={`draft-section-${repo}-${b.number}`}>Section</label>
                      <select id={`draft-section-${repo}-${b.number}`} name="section" defaultValue={b.section} className="rd-select">
                        {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <div className="rd-edit-actions">
                        <button type="submit" className="btn primary sm">Save</button>
                      </div>
                    </form>
                    <form method="post" action="/api/release-draft" className="rd-leave">
                      <input type="hidden" name="installationId" value={installationId} />
                      <input type="hidden" name="repo" value={repo} />
                      <input type="hidden" name="number" value={b.number} />
                      <input type="hidden" name="action" value="leaveOut" />
                      <button type="submit" className="rd-text-btn">Leave out</button>
                    </form>
                  </details>
                ) : (
                  <div className="rd-row rd-row-static">
                    <BulletText text={b.text} number={b.number} breaking={b.breaking} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          {section === "Changed" && botBullet && <p className="rd-bot">{botBullet}</p>}
        </section>
      ))}
    </div>
  );
}
