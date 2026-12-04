import { absoluteUrl, site } from "@/lib/site";

/** Feedly's subscribe page for the site's RSS feed. */
export function feedlyUrl() {
  return `https://feedly.com/i/subscription/feed%2F${encodeURIComponent(absoluteUrl("/rss.xml"))}`;
}

/** Feedly's official follow badge (71×28), hosted by Feedly. */
function Badge({ eager = false }: { eager?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- official badge served by Feedly, kept as-is
    <img
      src="https://s3.feedly.com/img/follows/feedly-follow-rectangle-volume-medium_2x.png"
      alt="Suivre sur Feedly"
      width={71}
      height={28}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}

/** Compact badge, for the article byline. */
export function FeedlyBadge() {
  return (
    <a className="feedly-badge" href={feedlyUrl()} target="_blank" rel="noopener noreferrer" title={`Suivre ${site.name} sur Feedly`}>
      <Badge eager />
    </a>
  );
}

/** End-of-article call to follow: the moment a reader who liked the piece decides to come back. */
export function FeedlyFollow() {
  return (
    <aside className="feedly-follow" aria-label="Suivre le site">
      <div>
        <p className="feedly-follow-title">Ne manquez aucun article</p>
        <p className="feedly-follow-text">Suivez {site.name} sur Feedly : chaque nouvel article arrive directement dans votre fil.</p>
      </div>
      <a className="feedly-follow-btn" href={feedlyUrl()} target="_blank" rel="noopener noreferrer" title={`Suivre ${site.name} sur Feedly`}>
        <Badge />
      </a>
    </aside>
  );
}
