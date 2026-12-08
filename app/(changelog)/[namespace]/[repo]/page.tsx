import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SECTIONS } from "@/lib/changelog";
import { schedulePublicChangelogViewed } from "@/lib/analytics/track";
import { buildPublicMeta, loadPublicChangelog, publicPageTitle } from "@/lib/public-changelog";
import { publicSiteOrigin } from "@/lib/request-origin";
import { getStore, StoreAuthError } from "@/lib/store";

export const revalidate = 300;

type Props = { params: Promise<{ namespace: string; repo: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { namespace, repo } = await params;
  const loaded = await loadPublicChangelog(namespace, repo, getStore());
  if (loaded.status === "store_unavailable") return { title: { absolute: "Changelog unavailable — Shiplog" } };
  if (loaded.status === "not_found") return { title: { absolute: "Changelog not found — Shiplog" } };
  const data = loaded.data;
  const title = publicPageTitle(namespace, repo);
  const description = `Public changelog for ${data.repoSlug}`;
  const pageUrl = buildPublicMeta(publicSiteOrigin(), namespace, repo).pageUrl;
  return {
    title,
    description,
    openGraph: { title, description, url: pageUrl },
    alternates: {
      types: {
        "application/rss+xml": `${pageUrl}/feed.xml`,
        "application/json": `${pageUrl}/feed.json`,
      },
    },
  };
}

export default async function PublicChangelogPage({ params }: Props) {
  const { namespace, repo } = await params;
  const loaded = await loadPublicChangelog(namespace, repo, getStore());
  // Throw rather than render: ISR keeps serving the last good page, and an uncached render fails with a 5xx
  // that monitors and CDNs see (error.tsx shows the outage copy). A 200 outage page would be cached for 5 minutes.
  if (loaded.status === "store_unavailable") throw new StoreAuthError("public changelog");
  if (loaded.status === "not_found") notFound();
  const data = loaded.data;
  schedulePublicChangelogViewed(data.repoSlug);
  const origin = publicSiteOrigin();
  const pageUrl = buildPublicMeta(origin, namespace, repo).pageUrl;
  const releases = data.document.releases.filter(
    (r) => r.version !== "Unreleased" || SECTIONS.some((s) => r.sections[s].length),
  );

  return (
    <>
      <header className="ch-header">
        <Link href="/" className="ch-brand">
          <img src="/brand/logo-mono-white.svg" alt="" width={22} height={22} />
          Shiplog
        </Link>
        <nav className="ch-nav" aria-label="Feeds">
          <Link href={`${pageUrl}/feed.xml`}>RSS</Link>
          <Link href={`${pageUrl}/feed.json`}>JSON</Link>
        </nav>
      </header>
      <main className="ch-wrap">
        <h1 className="ch-title">{repo}</h1>
        <p className="ch-sub">{namespace}/{repo}</p>
        {releases.length === 0 ? (
          <p className="ch-sub">No releases yet. Merges will show up here once Shiplog writes the changelog.</p>
        ) : (
          releases.map((rel) => (
            <article className="ch-release" key={rel.version}>
              <h2>{rel.version === "Unreleased" ? "Unreleased" : `v${rel.version}`}</h2>
              {rel.date ? <p className="ch-date">{rel.date}</p> : null}
              {rel.summary ? <p className="ch-summary">{rel.summary}</p> : null}
              {SECTIONS.map((section) =>
                rel.sections[section].length ? (
                  <div key={section}>
                    <h3>{section}</h3>
                    <ul>
                      {rel.sections[section].map((bullet) => (
                        <li key={bullet}>{bullet}</li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
            </article>
          ))
        )}
        {data.showPoweredBy ? (
          <Link href="/" className="ch-badge">
            Changelog by <strong>Shiplog</strong>
          </Link>
        ) : null}
      </main>
    </>
  );
}
