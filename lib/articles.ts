import { apiClient } from "@/sanity/lib/client";
import { isLoneMediaPaste, mediaEmbedSrc, youtubePlayerSrc } from "@/lib/embeds";
import { sanityImageSource } from "@/sanity/lib/image";
import { THEMES } from "@/lib/themes";
import type { PortableTextBlock } from "@portabletext/react";
import { cacheLife, cacheTag } from "next/cache";

export const PAGE_SIZE = 20;

export type ArticleSummary = {
  slug: string;
  title: string;
  excerpt: string | null;
  published_at: string | null;
  author: string | null;
  tags: string[];
  image: string | null;
  videoUrl: string | null;
  live: boolean;
  liveYoutubeUrl: string | null;
};

export function articleHasMedia(article: {
  image?: string | null;
  videoUrl?: string | null;
  live?: boolean;
  liveYoutubeUrl?: string | null;
}) {
  return Boolean(article.liveYoutubeUrl) || Boolean(article.videoUrl) || Boolean(article.image);
}

export type Article = ArticleSummary & {
  content_html: string | null;
  body: PortableTextBlock[] | null;
};

function asStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function articleCacheTag(slug: string) {
  const tag = `article:${slug}`;
  if (tag.length <= 240) return tag;
  let hash = 2166136261;
  for (let index = 0; index < slug.length; index += 1) {
    hash ^= slug.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `article:${(hash >>> 0).toString(16)}`;
}

function titleFromSlug(slug: string) {
  const last = slug.split("/").pop() ?? slug;
  const words = last.replace(/\.html?$/i, "").replace(/-/g, " ").replace(/\s+/g, " ").trim();
  if (!words) return "Article sans titre";
  return words.charAt(0).toLocaleUpperCase("fr-FR") + words.slice(1);
}

function displayImage(url: string) {
  if (/\/filters:no_upscale\(\)\/https?%3A/i.test(url)) return "";
  return url.replace(/\/\d{2,4}x\d{2,4}\/smart\//, "/");
}

function iso(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function paris(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  return { year: Number(year), month: `${year}-${month}`, day: `${year}-${month}-${day}` };
}

function compareIdDesc(left: string, right: string) {
  const a = /^article-(\d+)$/.exec(left)?.[1];
  const b = /^article-(\d+)$/.exec(right)?.[1];
  if (a && b) {
    if (a.length !== b.length) return b.length - a.length;
    return a < b ? 1 : a > b ? -1 : 0;
  }
  if (a) return -1;
  if (b) return 1;
  return left < right ? 1 : left > right ? -1 : 0;
}

type RawArticle = {
  id: string;
  slug: string | null;
  title?: string | null;
  excerpt?: string | null;
  publishedAt?: string | null;
  modifiedOn?: string | null;
  author?: string | null;
  tags?: unknown;
  imageUrls?: unknown;
  cover?: { ref?: string | null; crop?: unknown; hotspot?: unknown } | null;
  videoUrl?: string | null;
  live?: boolean | null;
  liveYoutubeUrl?: string | null;
  bodyEmbed?: string | null;
  bodyStart?: string | null;
  categories?: unknown;
  legacyHtml?: string | null;
  body?: PortableTextBlock[] | null;
};

type CatalogArticle = ArticleSummary & {
  legacyId: string;
  modified: string | null;
  categories: string[];
  parisDay: string | null;
  parisMonth: string | null;
  parisYear: number | null;
};

const ARTICLE_PROJECTION = `{
  "id": _id,
  "slug": slug.current,
  title,
  excerpt,
  publishedAt,
  modifiedOn,
  "author": author->name,
  tags,
  "imageUrls": imageUrls[0...4],
  "cover": cover{ "ref": asset._ref, crop, hotspot },
  "videoUrl": coverVideo.asset->url,
  live,
  liveYoutubeUrl,
  "bodyEmbed": body[_type == "embed"][0].url,
  "bodyStart": select(body[0]._type == "block" => array::join(body[0].children[].text, "")),
  "categories": categories[]._ref
}`;

function themeIds(value: unknown) {
  const known = new Set<string>(THEMES.map((theme) => theme.id));
  return asStrings(value)
    .map((ref) => (ref.startsWith("category-") ? ref.slice("category-".length) : ""))
    .filter((id) => known.has(id));
}

function coverImage(row: RawArticle) {
  if (row.cover?.ref) {
    return sanityImageSource({
      asset: { _ref: row.cover.ref },
      crop: row.cover.crop,
      hotspot: row.cover.hotspot,
    });
  }
  const images = asStrings(row.imageUrls).map(displayImage).filter(Boolean);
  return images[0] ?? null;
}

/** Lien YouTube de l'article : le champ dédié, sinon la vidéo du texte (bloc vidéo, ou adresse collée en première ligne). */
function youtubeLink(row: RawArticle) {
  const field = row.liveYoutubeUrl?.trim();
  if (field) return field;
  if (row.bodyEmbed && youtubePlayerSrc(row.bodyEmbed)) return mediaEmbedSrc(row.bodyEmbed);
  if (row.bodyStart && isLoneMediaPaste(row.bodyStart) && youtubePlayerSrc(row.bodyStart)) return mediaEmbedSrc(row.bodyStart);
  return null;
}

function toSummary(row: RawArticle): CatalogArticle | null {
  if (!row.slug) return null;
  const published = iso(row.publishedAt);
  const place = published ? paris(published) : null;
  return {
    legacyId: row.id,
    slug: row.slug,
    title: row.title?.trim() || titleFromSlug(row.slug),
    excerpt: row.excerpt ?? null,
    published_at: published,
    author: row.author ?? null,
    tags: asStrings(row.tags),
    image: coverImage(row),
    videoUrl: typeof row.videoUrl === "string" && row.videoUrl ? row.videoUrl : null,
    live: row.live === true,
    liveYoutubeUrl: youtubeLink(row),
    modified: iso(row.modifiedOn),
    categories: themeIds(row.categories),
    parisDay: place?.day ?? null,
    parisMonth: place?.month ?? null,
    parisYear: place?.year ?? null,
  };
}

function compareArticles(left: CatalogArticle, right: CatalogArticle) {
  if (left.published_at && right.published_at) {
    const diff = Date.parse(right.published_at) - Date.parse(left.published_at);
    if (diff !== 0) return diff;
    return compareIdDesc(left.legacyId, right.legacyId);
  }
  if (left.published_at) return -1;
  if (right.published_at) return 1;
  return compareIdDesc(left.legacyId, right.legacyId);
}

async function loadCatalog() {
  "use cache";
  cacheLife("days");
  cacheTag("articles");
  const rows = await apiClient.fetch<RawArticle[]>(`*[_type == "article"]${ARTICLE_PROJECTION}`);
  return rows.flatMap((row) => {
    const article = toSummary(row);
    return article ? [article] : [];
  }).sort(compareArticles);
}

/** Live change souvent : court cache, même tag `articles` pour invalidation webhook. */
async function loadLiveArticle() {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag("articles");
  const row = await apiClient.fetch<RawArticle | null>(
    `*[_type == "article" && live == true] | order(_updatedAt desc)[0]${ARTICLE_PROJECTION}`,
  );
  return row ? toSummary(row) : null;
}

function applyLiveState(catalog: CatalogArticle[], live: CatalogArticle | null) {
  if (!live) {
    return catalog.some((article) => article.live)
      ? catalog.map((article) => (article.live ? { ...article, live: false } : article))
      : catalog;
  }

  let found = false;
  const next = catalog.map((article) => {
    if (article.slug === live.slug) {
      found = true;
      return {
        ...article,
        image: live.image,
        videoUrl: live.videoUrl,
        live: true,
        liveYoutubeUrl: live.liveYoutubeUrl,
      };
    }
    return article.live ? { ...article, live: false } : article;
  });
  if (found) return next;
  return [live, ...next].sort(compareArticles);
}

/**
 * L'épingle n'est valable que si un seul article la porte. L'import d'origine a laissé
 * ce drapeau sur des centaines d'articles : ils restent à leur date tant que le Studio
 * n'a pas désigné un article unique.
 */
async function loadPinnedSlug() {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  cacheTag("articles");
  const slugs = await apiClient.fetch<string[]>(
    `*[_type == "article" && "pinned" in flags && defined(slug.current)][0...2].slug.current`,
  );
  return slugs.length === 1 ? slugs[0] : null;
}

async function getCatalog() {
  const [catalog, live] = await Promise.all([loadCatalog(), loadLiveArticle()]);
  return applyLiveState(catalog, live);
}

/** Catalogue des listes visibles : l'article épinglé d'abord, puis l'ordre chronologique. */
async function getPinnedCatalog() {
  const [catalog, slug] = await Promise.all([getCatalog(), loadPinnedSlug()]);
  const pinned = slug ? catalog.find((article) => article.slug === slug) : undefined;
  return pinned ? [pinned, ...catalog.filter((article) => article !== pinned)] : catalog;
}

function fold(value: string) {
  return value.toLocaleLowerCase("fr-FR");
}

function themeForTagList(tags: string[] | null) {
  if (!tags?.length) return null;
  return THEMES.find((theme) => theme.tags.length === tags.length && theme.tags.every((tag) => tags.includes(tag))) ?? null;
}

export function articlePath(slug: string) {
  return `/${slug.split("/").map(encodeURIComponent).join("/")}`;
}

export function formatDate(value: Date | string | null) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(date);
}

export async function listArticles(
  page: number,
  tag?: string,
  date?: string,
  period?: { month?: string | null; fromYear?: number | null; toYear?: number | null },
) {
  const requested = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  const filter = tag?.trim() || null;
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const month = period?.month && /^\d{4}-\d{2}$/.test(period.month) ? period.month : null;
  const fromYear = period?.fromYear && period.toYear ? Math.min(period.fromYear, period.toYear) : null;
  const toYear = period?.fromYear && period.toYear ? Math.max(period.fromYear, period.toYear) : null;
  const catalog = await getPinnedCatalog();
  const matched = catalog.filter((article) => {
    if (filter && !article.tags.includes(filter)) return false;
    if (day && article.parisDay !== day) return false;
    if (month && article.parisMonth !== month) return false;
    if (fromYear !== null && toYear !== null) {
      if (article.parisYear === null || article.parisYear < fromYear || article.parisYear > toYear) return false;
    }
    return true;
  });
  const count = matched.length;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const safePage = Math.min(requested, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;

  return {
    articles: matched.slice(start, start + PAGE_SIZE),
    page: safePage,
    total: count,
    totalPages,
    tag: filter,
    date: day,
    month,
    fromYear,
    toYear,
  };
}

export async function latestArchiveMonth(tag?: string) {
  const filter = tag?.trim() || null;
  const catalog = await getCatalog();
  const article = catalog.find((item) => item.published_at && (!filter || item.tags.includes(filter)));
  return article?.parisMonth ?? null;
}

export async function listArchiveDays(tag?: string) {
  const filter = tag?.trim() || null;
  const catalog = await getCatalog();
  const days = new Set<string>();
  for (const article of catalog) {
    if (!article.parisDay) continue;
    if (filter && !article.tags.includes(filter)) continue;
    days.add(article.parisDay);
  }
  return [...days].sort();
}

export async function getHomepage() {
  const catalog = await getCatalog();
  const counts = new Map<string, number>();
  for (const article of catalog) {
    for (const tag of article.tags) {
      if (tag.length > 1) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  const tags = [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "fr"))
    .slice(0, 16)
    .map(([tag]) => tag);

  return {
    articles: catalog.slice(0, 18),
    tags,
  };
}

export async function resolveArchiveSlugs(paths: string[]) {
  const cleaned = [
    ...new Set(
      paths
        .map((path) => path.replace(/^\/+|\/+$/g, "").slice(0, 240))
        .filter((path) => path.length > 0 && !path.includes("..")),
    ),
  ].slice(0, 200);
  if (!cleaned.length) return {} as Record<string, string>;

  const leaves = [
    ...new Set(
      cleaned
        .map((path) => path.replace(/\.html?$/i, "").split("/").pop() || "")
        .filter((leaf) => leaf.length > 2),
    ),
  ];
  const cleanedSet = new Set(cleaned);
  const leafSet = new Set(leaves);
  const catalog = await getCatalog();
  const slugs = catalog
    .filter((article) => {
      const plain = article.slug.replace(/\.html?$/i, "");
      const leaf = plain.split("/").pop() || "";
      return cleanedSet.has(article.slug) || cleanedSet.has(plain) || (leafSet.size > 0 && leafSet.has(leaf));
    })
    .map((article) => article.slug);

  const buckets = new Map<string, Set<string>>();
  const add = (key: string, slug: string) => {
    const set = buckets.get(key) ?? new Set<string>();
    set.add(slug);
    buckets.set(key, set);
  };
  for (const slug of slugs) {
    const plain = slug.replace(/\.html?$/i, "");
    add(slug, slug);
    add(plain, slug);
    const leaf = plain.split("/").pop();
    if (leaf && leaves.includes(leaf)) add(leaf, slug);
  }

  const resolved: Record<string, string> = {};
  for (const path of cleaned) {
    const hits = buckets.get(path);
    if (hits?.size === 1) resolved[path] = [...hits][0];
  }
  return resolved;
}

export async function getArticle(slug: string) {
  "use cache";
  cacheLife("days");
  cacheTag("articles", articleCacheTag(slug));
  const row = await apiClient.fetch<RawArticle | null>(
    `*[_type == "article" && slug.current == $slug][0]{
      "id": _id,
      "slug": slug.current,
      title,
      excerpt,
      publishedAt,
      modifiedOn,
      "author": author->name,
      tags,
      "imageUrls": imageUrls[0...4],
      "cover": cover{ "ref": asset._ref, crop, hotspot },
      "videoUrl": coverVideo.asset->url,
      live,
      liveYoutubeUrl,
      "categories": categories[]._ref,
      legacyHtml,
      body
    }`,
    { slug },
  );
  const article = row ? toSummary(row) : null;
  if (!article || !row) return null;
  const body = Array.isArray(row.body) && row.body.length > 0 ? row.body : null;
  return {
    ...article,
    content_html: row.legacyHtml ?? null,
    body,
  } satisfies Article;
}

export async function listSitemapArticles() {
  const catalog = await getCatalog();
  return catalog.map((article) => ({
    slug: article.slug,
    updated: article.modified ?? article.published_at,
  }));
}

export async function listFeedArticles(limit = 30) {
  const catalog = await getCatalog();
  return catalog.slice(0, limit).map((article) => ({
    slug: article.slug,
    title: article.title,
    excerpt: article.excerpt,
    published_at: article.published_at,
    author: article.author,
    tags: article.tags.slice(0, 4),
  }));
}

export type GazetteMonth = {
  key: string;
  count: number;
  title: string | null;
  slug: string | null;
};

export type GazetteData = {
  articles: ArticleSummary[];
  dossiers: ArticleSummary[];
  featured: ArticleSummary | null;
  callout: ArticleSummary | null;
  filtered: number;
  total: number;
  months: GazetteMonth[];
  tags: { tag: string; count: number }[];
  themes: { id: string; count: number }[];
};

export async function getGazette(options: {
  tags: string[] | null;
  q: string | null;
  year: number | null;
  limit: number;
}): Promise<GazetteData> {
  const tags = options.tags?.map((tag) => tag.trim()).filter(Boolean) ?? [];
  const theme = themeForTagList(tags.length ? tags : null);
  const needle = options.q?.trim().replace(/[%_]/g, "").slice(0, 80) || null;
  const needleFold = needle ? fold(needle) : null;
  const year = options.year && options.year >= 2000 && options.year <= 2100 ? options.year : null;
  const limit = Math.min(Math.max(options.limit, 1), 80);
  const [catalog, ordered] = await Promise.all([getCatalog(), getPinnedCatalog()]);

  const matched = ordered.filter((article) => {
    if (theme) {
      if (!article.categories.includes(theme.id)) return false;
    } else if (tags.length && !tags.some((tag) => article.tags.includes(tag))) {
      return false;
    }
    if (needleFold) {
      const title = fold(article.title);
      const excerpt = fold(article.excerpt ?? "");
      if (!title.includes(needleFold) && !excerpt.includes(needleFold)) return false;
    }
    if (year !== null && article.parisYear !== year) return false;
    return true;
  });

  const months = new Map<string, GazetteMonth>();
  for (const article of catalog) {
    if (!article.parisMonth) continue;
    const month = months.get(article.parisMonth);
    if (month) month.count += 1;
    else months.set(article.parisMonth, { key: article.parisMonth, count: 1, title: article.title, slug: article.slug });
  }

  const tagCounts = new Map<string, number>();
  for (const article of catalog) {
    for (const tag of article.tags) {
      if (tag.length > 2) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const featured = catalog.find((article) => {
    const title = fold(article.title);
    return title.includes(fold("école des mystères")) || title.includes(fold("ecole des mysteres"));
  });
  const callout = catalog.find((article) => {
    const title = fold(article.title);
    const excerpt = fold(article.excerpt ?? "");
    return title.includes(fold("méthylène")) || title.includes(fold("methylene")) || excerpt.includes(fold("méthylène"));
  });

  return {
    articles: matched.slice(0, limit),
    dossiers: catalog.slice(0, 6),
    featured: featured ?? null,
    callout: callout ?? null,
    filtered: matched.length,
    total: catalog.length,
    months: [...months.values()].sort((left, right) => (left.key < right.key ? 1 : left.key > right.key ? -1 : 0)),
    tags: [...tagCounts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "fr"))
      .slice(0, 24)
      .map(([tag, count]) => ({ tag, count })),
    themes: THEMES.map((item) => ({
      id: item.id,
      count: catalog.filter((article) => article.categories.includes(item.id)).length,
    })),
  };
}
