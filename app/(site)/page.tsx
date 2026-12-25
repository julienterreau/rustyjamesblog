import { ArticleMedia } from "@/components/article-media";
import { articlePath, getGazette, type ArticleSummary } from "@/lib/articles";
import { THEMES, themeById } from "@/lib/themes";
import { FeedlyBadge } from "@/components/feedly-follow";
import { GazetteSubscribe } from "@/components/gazette-subscribe";
import { LikeCard } from "@/components/like-card";
import { ShareArticle } from "@/components/share-article";
import { ReaderMap } from "@/components/visits/reader-map";
import { getVisitorStats } from "@/lib/visits/stats";
import { site } from "@/lib/site";
import type { Metadata } from "next";
import Link from "next/link";
import { preload } from "react-dom";
import { Suspense } from "react";

type HomeParams = { q?: string; rubrique?: string; annee?: string; suite?: string };

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<HomeParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  const filtered = Boolean(params.q?.trim() || params.rubrique?.trim() || params.annee?.trim() || params.suite);

  return {
    title: { absolute: site.title },
    description: site.description,
    alternates: { canonical: "/" },
    robots: filtered
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
            "max-video-preview": -1,
          },
        },
    openGraph: {
      title: site.title,
      description: site.description,
      url: "/",
      type: "website",
    },
  };
}

const FILTERS = [
  { label: "Toutes", id: "" },
  { label: "Occultisme", id: "esoterisme" },
  { label: "Géopolitique", id: "geopolitique" },
  { label: "Sciences", id: "sciences" },
  { label: "Santé", id: "sante" },
];

const MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const QUOTE = "« Chaque organe correspond à un idéal spirituel, une constellation étoilée ou un élément alchimique. Par cette connexion, les anciens philosophes pouvaient influencer le cours du monde. »";

export default function Home({ searchParams }: { searchParams: Promise<HomeParams> }) {
  return (
    <Suspense fallback={<p className="wrap fil-wrap">Chargement des archives…</p>}>
      <GazetteHome searchParams={searchParams} />
    </Suspense>
  );
}

function pageHref(next: { rubrique?: string; q?: string; annee?: string; suite?: number }, hash = "") {
  const params = new URLSearchParams();
  if (next.rubrique) params.set("rubrique", next.rubrique);
  if (next.q) params.set("q", next.q);
  if (next.annee) params.set("annee", next.annee);
  if (next.suite && next.suite > 17) params.set("suite", String(next.suite));
  const query = params.toString();
  return `/${query ? `?${query}` : ""}${hash}`;
}

function parisDate(iso: string | null) {
  if (!iso) return { key: "nodate", label: "Sans date", heading: "Sans date" };
  const numeric = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
  const [year, month, day] = numeric.split("-");
  const name = MONTHS[Number(month) - 1] ?? month;
  return {
    key: `${year}-${month}`,
    label: `${Number(day)} ${name} ${year}`,
    heading: `${name} ${year}`,
  };
}

function plain(value: string | null) {
  return (value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

async function GazetteHome({ searchParams }: { searchParams: Promise<HomeParams> }) {
  const params = await searchParams;
  const theme = themeById(params.rubrique);
  const rubrique = theme?.id ?? "";
  const q = params.q?.trim().slice(0, 80) || "";
  const annee = /^\d{4}$/.test(params.annee ?? "") ? params.annee : "";
  const suite = Math.min(80, Math.max(17, Number(params.suite) || 17));
  const data = await getGazette({
    tags: theme ? [...theme.tags] : null,
    q: q || null,
    year: annee ? Number(annee) : null,
    limit: suite,
  });

  preload("/gazette/hero-banner.jpg", { as: "image", fetchPriority: "high" });

  const lead = data.articles[0] ?? null;
  const rows = data.articles.slice(1);
  const groups: { key: string; heading: string; items: ArticleSummary[] }[] = [];
  for (const article of rows) {
    const date = parisDate(article.published_at);
    const last = groups.at(-1);
    if (!last || last.key !== date.key) groups.push({ key: date.key, heading: date.heading, items: [article] });
    else last.items.push(article);
  }

  const base = { rubrique, q, annee };
  const count = new Intl.NumberFormat("fr-FR");

  return (
    <main>
      <section className="hero" aria-label="Rusty James News, le Capitole sous l'orage">
        <img
          src="/gazette/hero-banner.jpg"
          sizes="100vw"
          alt="Le Capitole de Washington sous un ciel d'orage violet, avec la colombe et la devise de Rusty James News"
          fetchPriority="high"
        />
      </section>

      <section className="featured" aria-label="Dossier spécial">
        <div className="wrap">
          <div className="feat-stamps">
            <span className="stamp">Dossier Spécial // Déclassification</span>
            <span className="live-dot-wrap">
              <span className="live-dot" aria-hidden="true" />
              Archives Centrales Non Censurées
            </span>
          </div>
          <h1 className="feat-title">
            <Link href={data.featured ? articlePath(data.featured.slug) : lead ? articlePath(lead.slug) : "/#une"}>
              {data.featured?.title ?? lead?.title ?? "Rusty James News — Sciences, politique et ésotérisme"}
            </Link>
          </h1>
          <p className="feat-quote">{QUOTE}</p>
          <div className="feat-meta">
            <span className="meta-chip">
              <span className="ms notranslate" translate="no" aria-hidden="true">verified_user</span>
              Indexation intégrale 2009–2026
            </span>
            <span className="meta-chip">
              <span className="ms notranslate" translate="no" aria-hidden="true">token</span>
              {count.format(data.total)} publications recensées · {count.format(data.total)} réimportées
            </span>
          </div>
        </div>
      </section>

      <div className="ticker">
        <div className="ticker-in">
          <div className="ticker-left">
            <span className="ticker-label">
              <span className="ms notranslate" translate="no" aria-hidden="true">emergency</span>
              Flash Découverte :
            </span>
            <Link className="ticker-text" href={lead ? articlePath(lead.slug) : "/#une"}>
              {lead ? `${parisDate(lead.published_at).label} — ${lead.title}` : "Chargement des dernières dépêches…"}
            </Link>
          </div>
          <Link className="ticker-more" href="/archives">
            Accéder aux registres chronologiques →
          </Link>
        </div>
      </div>

      <div className="wrap fil-wrap" id="une">
        <div className="fil-head">
          <div>
            <div className="rubric-row">
              <span className="sq" aria-hidden="true" />
              <span className="rubric">Registre d&apos;actualité &amp; Investigation</span>
            </div>
            <h2 className="h-lg">LE FIL DES ARCHIVES &amp; INVESTIGATIONS RÉCENTES</h2>
            <span className="fil-count">
              {count.format(data.filtered)} articles sur {count.format(data.total)} importés
            </span>
          </div>
          <div className="fil-filters" role="group" aria-label="Filtrer le fil par rubrique">
            {FILTERS.map((filter) => (
              <Link
                key={filter.label}
                href={pageHref({ ...base, rubrique: filter.id, suite: 17 }, "#une")}
                className={`fil-btn${filter.id === rubrique ? " is-active" : ""}`}
                scroll={false}
              >
                {filter.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="broadsheet">
          <div className={q ? "col-main notranslate" : "col-main"} translate={q ? "no" : undefined}>
            {lead ? <Lead article={lead} /> : null}
            {rubrique || q || annee ? (
              <div className="chips">
                {rubrique ? (
                  <span className="chip">
                    {theme?.name ?? rubrique}
                    <Link href={pageHref({ ...base, rubrique: "" }, "#une")} aria-label="Retirer">
                      ×
                    </Link>
                  </span>
                ) : null}
                {annee ? (
                  <span className="chip">
                    {annee}
                    <Link href={pageHref({ ...base, annee: "" }, "#une")} aria-label="Retirer">
                      ×
                    </Link>
                  </span>
                ) : null}
                {q ? (
                  <span className="chip">
                    « {q} »
                    <Link href={pageHref({ ...base, q: "" }, "#une")} aria-label="Retirer">
                      ×
                    </Link>
                  </span>
                ) : null}
                <Link className="reset" href="/#une">
                  Réinitialiser
                </Link>
              </div>
            ) : null}
            {groups.map((group) => (
              <section key={group.key}>
                <div className="wire-month">{group.heading}</div>
                {group.items.map((article) => (
                  <Row key={article.slug} article={article} />
                ))}
              </section>
            ))}
            {data.articles.length === 0 ? (
              <div className="empty">
                Aucun article ne correspond à ces critères.
              </div>
            ) : null}
            {data.filtered > data.articles.length ? (
              <div className="loadmore-wrap">
                <Link className="btn-ghost" href={pageHref({ ...base, suite: suite + 16 })} scroll={false}>
                  Afficher plus d&apos;articles
                </Link>
              </div>
            ) : null}
          </div>

          <aside className="col-side" aria-label="Dossiers et dépêches latérales">
            <div className="side-box">
              <div className="side-box-h">
                <span className="rubric-with-ico">
                  <span className="ms notranslate" translate="no" aria-hidden="true">history_edu</span>
                  Dossiers à lire
                </span>
                <span className="side-note-r">Textes intégraux</span>
              </div>
              <ol className="ds-list">
                {data.dossiers.map((article) => (
                  <li key={article.slug}>
                    <span className="ds-date">{parisDate(article.published_at).label}</span>
                    <h4 className="ds-title">
                      <Link href={articlePath(article.slug)}>{article.title}</Link>
                    </h4>
                    {plain(article.excerpt) ? <p className="ds-ex">{plain(article.excerpt)}</p> : null}
                  </li>
                ))}
              </ol>
            </div>

            <form className="side-search notranslate" action="/#une" method="get" translate="no">
              {rubrique ? <input type="hidden" name="rubrique" value={rubrique} /> : null}
              {annee ? <input type="hidden" name="annee" value={annee} /> : null}
              <label className="sr-only" htmlFor="q-side">
                Terminal de recherche
              </label>
              <input id="q-side" type="search" name="q" defaultValue={q} placeholder="Terminal de recherche…" aria-label="Rechercher dans les archives" autoComplete="off" />
            </form>

            <div className="news-box">
              <div className="news-h">
                <span className="ms notranslate" translate="no" aria-hidden="true">mark_email_unread</span>
                <span className="rubric">Dépêche Directe</span>
              </div>
              <h3 className="news-title">Abonnez-vous à la Lettre Confidentielle de Rusty James</h3>
              <p className="news-desc">
                Recevez les alertes de déclassification et les synthèses d&apos;investigation.
              </p>
              <GazetteSubscribe />
            </div>

            {data.callout ? (
              <div className="callout">
                <span className="callout-rubric">Enquête exclusive</span>
                <h3 className="callout-title">
                  <Link href={articlePath(data.callout.slug)}>{data.callout.title}</Link>
                </h3>
                <p className="callout-desc">
                  {plain(data.callout.excerpt).slice(0, 180) ||
                    "Étude documentée sur le donneur d’électrons mitochondrial et son rôle dans la réversion des états d’hypoxie tissulaire."}
                </p>
                <div className="callout-actions">
                  <ShareArticle path={articlePath(data.callout.slug)} title={data.callout.title} />
                  <Link className="callout-more" href={articlePath(data.callout.slug)}>
                    Consulter le dossier complet →
                  </Link>
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      </div>

      <section className="hubs-sec" id="categories">
        <div className="hubs-head">
          <div className="rubric-row">
            <span className="sq" aria-hidden="true" />
            <span className="rubric">Classification Thématique</span>
          </div>
          <h2 className="h-lg">EXPLORATION PAR RUBRIQUES &amp; THÉMATIQUES</h2>
          <p className="hubs-desc">Filtrez l&apos;ensemble des dépêches et des dossiers par pôles de recherche interdisciplinaires.</p>
        </div>
        <div className="hubs-grid">
          {THEMES.map((themeItem) => {
            const total = data.themes.find((item) => item.id === themeItem.id)?.count ?? 0;
            return (
              <Link key={themeItem.id} className="hub" href={`/?rubrique=${themeItem.id}#une`}>
                <span className="hub-top">
                  <span className="ms hub-ico notranslate" translate="no" aria-hidden="true">{themeItem.ico}</span>
                  <span className="hub-code">CODE: {themeItem.code}</span>
                </span>
                <h3 className="hub-title">{themeItem.name}</h3>
                <p className="hub-desc">{themeItem.desc}</p>
                <span className="hub-foot">
                  <span>{count.format(total)} articles</span>
                  <span className="hub-arrow" aria-hidden="true">→</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="home-map" aria-label="Carte des visiteurs">
        <div className="home-map-in">
          <Suspense fallback={<div className="readers-stage" />}>
            <HomeReaders />
          </Suspense>
          <LikeCard />
        </div>
      </section>
    </main>
  );
}

async function HomeReaders() {
  const stats = await getVisitorStats("tout");
  return <ReaderMap points={stats.points} lands={false} />;
}

function Foot({ article }: { article: ArticleSummary }) {
  return (
    <div className="rc-foot">
      <div className="rc-foot-actions">
        <FeedlyBadge />
        <ShareArticle path={articlePath(article.slug)} title={article.title} />
      </div>
      <Link className="rc-more" href={articlePath(article.slug)}>
        Consulter l’article →
      </Link>
    </div>
  );
}

function Lead({ article }: { article: ArticleSummary }) {
  const date = parisDate(article.published_at);
  return (
    <article className="lead-card">
      <div className="lc-media">
        <ArticleMedia
          title={article.title}
          tags={article.tags}
          slug={article.slug}
          image={article.image}
          videoUrl={article.videoUrl}
          live={article.live}
          liveYoutubeUrl={article.liveYoutubeUrl}
          priority
        />
      </div>
      <div className="lc-body">
        <div className="rc-meta">
          <span>{date.label}</span>
          <span className="rc-cat">{article.tags[0] ?? "Actualités"}</span>
        </div>
        <h3 className="rc-title">
          <Link href={articlePath(article.slug)}>{article.title}</Link>
        </h3>
        {plain(article.excerpt) ? <p className="rc-ex">{plain(article.excerpt)}</p> : null}
        <Foot article={article} />
      </div>
    </article>
  );
}

function Row({ article }: { article: ArticleSummary }) {
  const date = parisDate(article.published_at);
  return (
    <article className="row-card has-media">
      <div className="rc-media">
        <ArticleMedia
          title={article.title}
          tags={article.tags}
          slug={article.slug}
          image={article.image}
          videoUrl={article.videoUrl}
          live={article.live}
          liveYoutubeUrl={article.liveYoutubeUrl}
        />
      </div>
      <div className="rc-body">
        <div className="rc-meta">
          <span>{date.label}</span>
          <span className="rc-cat">{article.tags[0] ?? "Actualités"}</span>
        </div>
        <h3 className="rc-title">
          <Link href={articlePath(article.slug)}>{article.title}</Link>
        </h3>
        {plain(article.excerpt) ? <p className="rc-ex">{plain(article.excerpt)}</p> : null}
        <Foot article={article} />
      </div>
    </article>
  );
}
