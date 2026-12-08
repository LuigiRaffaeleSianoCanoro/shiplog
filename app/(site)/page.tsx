import type { Metadata } from "next";
import { env } from "@/lib/env";
import { HOME_TITLE, homeJsonLd, homeLede, jsonLdScript, publicMarketingOrigin, publicPageMetadata } from "@/lib/site";
import { Mascot } from "./Mascot";

const provider = env.llmProvider;

export const metadata: Metadata = publicPageMetadata({
  title: HOME_TITLE,
  description: homeLede(provider),
  path: "/",
});

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(homeJsonLd(publicMarketingOrigin(), provider)) }} />
      <main>
        <div className="wrap">
          <section className="hero">
            <div className="hero-card">
              <span className="pill outline fade-up">Origin App · beta</span>
              <h1 className="fade-up d1" style={{ marginTop: 18 }}>Your merges,<br /><span className="accent">written up.</span></h1>
              <p className="lede fade-up d2">{homeLede(provider)}</p>
              <div className="row fade-up d3">
                <a className="btn primary" href="/api/install/start">Install on Origin</a>
                <a className="btn" href="/setup">See setup</a>
              </div>
            </div>
            <Mascot />
          </section>
          <pre className="code fade-up d3">{`## [Unreleased]

`}<span className="h">### Added</span>{`
- Launch telemetry for the ignition path (#17)

`}<span className="h">### Fixed</span>{`
- Countdown no longer skips a second on resume (#18)`}<span className="ticker">&nbsp;</span></pre>
        </div>
        <section className="waterline" aria-label="How it works">
          <div className="wrap">
            <div className="grid3">
              <div className="panel"><div className="step">01</div><h2>Merge</h2><p className="muted">A merged PR triggers a signed webhook. Shiplog classifies it (feat → Added, fix → Fixed…).</p></div>
              <div className="panel"><div className="step">02</div><h2>Draft</h2><p className="muted">A Cursor cloud agent on your key edits only CHANGELOG.md and opens a PR. No key? You get a copy-ready prompt.</p></div>
              <div className="panel"><div className="step">03</div><h2>Release</h2><p className="muted">Comment <code>/shiplog release v1.2.0</code> and Unreleased becomes a dated section with a summary.</p></div>
            </div>
            <footer><span className="foot-card">Shiplog is an independent Origin App. Not affiliated with Cursor.</span></footer>
          </div>
        </section>
      </main>
    </>
  );
}
