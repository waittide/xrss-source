/// <reference path="../types/plugin-sdk.d.ts" />

const BASE_URL = "https://baoyu.io";
const FEED_URL = "https://s.baoyu.io/feed.xml";
const MAX_HTTP_REQUESTS = 16;
const TIME_BUDGET_MS = 16000;

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
  Referer: "https://baoyu.io/",
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#([0-9]+);/g, (_m, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

const ENGLISH_MONTHS = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};

function parseFlexibleDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T00:00:00.000Z`;
  }
  const enMatch = s.match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/);
  if (enMatch) {
    const mm = ENGLISH_MONTHS[enMatch[1].toLowerCase()];
    if (mm) {
      const dd = String(enMatch[2]).padStart(2, "0");
      return `${enMatch[3]}-${mm}-${dd}T00:00:00.000Z`;
    }
  }
  const ts = Date.parse(s);
  return Number.isNaN(ts) ? "" : new Date(ts).toISOString();
}

function extractXmlTag(xml, tag) {
  const m = String(xml || "").match(
    new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"),
  );
  return m ? decodeXmlEntities(m[1].trim()).replace(/\s+/g, " ").trim() : "";
}

function shouldFetchFullText(ctx) {
  const q = String(ctx.query.full || "").trim().toLowerCase();
  if (q === "0" || q === "false") return false;
  if (q === "1" || q === "true") return true;
  if (typeof ctx.settings.fetchFullText === "boolean") return ctx.settings.fetchFullText;
  return String(ctx.settings.fetchFullText ?? "true").toLowerCase() !== "false";
}

function resolveLimit(ctx, fetchFullText) {
  const raw = Number.parseInt(String(ctx.query.limit || ctx.settings.limit || "10"), 10);
  const parsed = Number.isFinite(raw) && raw > 0 ? raw : 10;
  return fetchFullText ? Math.min(parsed, MAX_HTTP_REQUESTS - 1) : Math.min(parsed, 50);
}

function normalizePostLink(ctx, rawLink) {
  const resolved = ctx.html.resolveUrl(BASE_URL + "/", rawLink || "");
  return resolved.replace(/\/+$/, "");
}

function parseRssItems(ctx, xml) {
  const blocks = String(xml || "").match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
  return blocks
    .map((block) => {
      const title = extractXmlTag(block, "title");
      const rawLink = extractXmlTag(block, "link");
      const link = normalizePostLink(ctx, rawLink);
      const guid = extractXmlTag(block, "guid") || link;
      const summary = extractXmlTag(block, "description");
      const pubDate = extractXmlTag(block, "pubDate");
      const author = extractXmlTag(block, "author") || extractXmlTag(block, "dc:creator");
      const catMatches = block.match(/<category\b[^>]*>[\s\S]*?<\/category>/gi) || [];
      const category = catMatches
        .map((c) => decodeXmlEntities(c.replace(/<\/?category\b[^>]*>/gi, "").trim()))
        .filter(Boolean);
      if (!title || !link) return null;
      return { title, link, guid, summary, pubDate, author, category };
    })
    .filter(Boolean);
}

function parseListingPage(ctx, html, section) {
  const cards = ctx.html.select(html, "article");
  return cards
    .map((card) => {
      const title = ctx.html.text(card, "h2");
      const href = ctx.html.attr(card, "a[href]", "href");
      if (!title || !href) return null;
      const link = normalizePostLink(ctx, href);
      if (!link.includes(`/${section}/`)) return null;
      const summary = ctx.html.text(card, "p.line-clamp-3");
      const dateText = ctx.html.text(card, "p.text-sm");
      const pubDate = parseFlexibleDate(dateText);
      return {
        title,
        link,
        guid: link,
        summary,
        pubDate,
        author: section === "blog" ? "宝玉" : "",
        category: [],
      };
    })
    .filter(Boolean);
}

function resolveRelativeUrls(ctx, html, baseUrl) {
  return String(html || "").replace(
    /\b(href|src)=(["'])([^"']+)\2/gi,
    (full, attr, quote, val) => {
      const trimmed = String(val || "").trim();
      if (
        !trimmed ||
        trimmed.startsWith("#") ||
        /^https?:\/\//i.test(trimmed) ||
        /^data:/i.test(trimmed) ||
        /^mailto:/i.test(trimmed) ||
        /^javascript:/i.test(trimmed)
      ) {
        return full;
      }
      const abs = ctx.html.resolveUrl(baseUrl, trimmed);
      return `${attr}=${quote}${escapeHtml(abs)}${quote}`;
    },
  );
}

function stripDangerousTags(html) {
  return String(html || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, "");
}

function fetchArticleDetail(ctx, link) {
  try {
    const resp = ctx.http.get(link, { headers: DEFAULT_HEADERS });
    if (resp.status >= 400) {
      return null;
    }
    const pageHtml = resp.text();
    const articleNodes = ctx.html.select(pageHtml, "article");
    const articleHtml = articleNodes.length > 0 ? articleNodes[0] : pageHtml;

    let proseHtml = ctx.html.html(articleHtml, "div.prose");
    if (!proseHtml || !proseHtml.trim()) {
      return null;
    }
    proseHtml = resolveRelativeUrls(ctx, stripDangerousTags(proseHtml), link).trim();

    const rawCover = ctx.html.attr(articleHtml, "article > img", "src");
    const coverUrl = rawCover ? ctx.html.resolveUrl(link, rawCover) : "";
    const coverAlt = ctx.html.attr(articleHtml, "article > img", "alt");
    const coverBlock =
      coverUrl && !proseHtml.includes(coverUrl)
        ? `<p><img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(coverAlt)}" /></p>`
        : "";

    const timeAttr = ctx.html.attr(articleHtml, "time", "datetime");
    const pubDate = parseFlexibleDate(timeAttr);
    const authorNodes = ctx.html.select(articleHtml, "div.text-muted-foreground p");
    const author = authorNodes
      .map((n) => ctx.html.text(n))
      .filter(Boolean)
      .join(", ");

    return {
      contentHtml: coverBlock + proseHtml,
      author,
      pubDate,
    };
  } catch {
    return null;
  }
}

function matchesSection(link, section) {
  if (section === "blog") return /\/blog\//i.test(link);
  if (section === "translations") return /\/translations\//i.test(link);
  return true;
}

function buildSectionFeed(ctx, section, meta) {
  const startedAt = Date.now();
  const fetchFull = shouldFetchFullText(ctx);
  const limit = resolveLimit(ctx, fetchFull);
  let remainingHttp = MAX_HTTP_REQUESTS;

  const feedXml = ctx.http.get(FEED_URL, { headers: DEFAULT_HEADERS }).text();
  remainingHttp -= 1;

  let entries = parseRssItems(ctx, feedXml).filter((it) => matchesSection(it.link, section));

  // If a filtered section has fewer items in feed.xml than requested, supplement from the listing page.
  const canSupplement =
    (section === "blog" || section === "translations") &&
    entries.length < limit &&
    remainingHttp > (fetchFull ? 1 : 0);
  if (canSupplement) {
    try {
      const listHtml = ctx.http
        .get(`${BASE_URL}/${section}`, { headers: DEFAULT_HEADERS })
        .text();
      remainingHttp -= 1;
      const seen = new Set(entries.map((it) => it.link));
      for (const card of parseListingPage(ctx, listHtml, section)) {
        if (!seen.has(card.link)) {
          seen.add(card.link);
          entries.push(card);
        }
      }
    } catch {
      // keep feed.xml items
    }
  }

  const selected = entries.slice(0, limit);
  const item = selected.map((entry) => {
    const fallbackHtml = entry.summary ? `<p>${escapeHtml(entry.summary)}</p>` : "";
    let description = fallbackHtml;
    let author = entry.author;
    let pubDate = entry.pubDate;

    if (fetchFull && remainingHttp > 0 && Date.now() - startedAt < TIME_BUDGET_MS) {
      remainingHttp -= 1;
      const detail = fetchArticleDetail(ctx, entry.link);
      if (detail && detail.contentHtml) {
        description = detail.contentHtml;
        if (!author && detail.author) author = detail.author;
        if (!pubDate && detail.pubDate) pubDate = detail.pubDate;
      }
    }

    return {
      title: entry.title,
      link: entry.link,
      guid: entry.guid,
      author,
      pubDate,
      category: entry.category,
      description,
    };
  });

  return {
    title: meta.title,
    link: meta.link,
    description: meta.description,
    image: `${BASE_URL}/apple-touch-icon.png`,
    item,
  };
}

export default definePlugin({
  id: "baoyu",
  name: "宝玉的分享",
  version: "1.0.0",
  group: "programming",
  baseUrl: BASE_URL,
  description:
    "宝玉的分享全文订阅（补全官方 feed.xml 仅含摘要的完整正文与题图，支持全部文章、博客与翻译）",
  settings: [
    {
      key: "fetchFullText",
      label: "抓取文章全文",
      type: "switch",
      description: "开启后抓取每篇文章的完整正文与封面图；关闭后仅返回官方 RSS 摘要",
      default: true,
    },
    {
      key: "limit",
      label: "单次拉取数量",
      type: "text",
      description: "开启全文抓取时最多拉取 15 篇（默认 10 篇），关闭时最多 50 篇",
      default: "10",
    },
  ],
  routes: [
    {
      path: "/feed",
      name: "全部文章（全文）",
      description: "基于官方 feed.xml 并自动补抓每篇文章的完整正文（包含博客与翻译）",
      example: "/baoyu/feed",
      async handler(ctx) {
        return buildSectionFeed(ctx, "all", {
          title: "宝玉的分享",
          link: BASE_URL,
          description:
            "宝玉的分享，主要在大语言模型、Prompt Engineering、软件工程、工程管理、前端等领域。",
        });
      },
    },
    {
      path: "/blog",
      name: "博客文章（全文）",
      description: "宝玉的分享 · 原创博客全文订阅",
      example: "/baoyu/blog",
      async handler(ctx) {
        return buildSectionFeed(ctx, "blog", {
          title: "宝玉的分享 · 博客",
          link: `${BASE_URL}/blog`,
          description: "宝玉的分享原创博客文章全文订阅",
        });
      },
    },
    {
      path: "/translations",
      name: "翻译文章（全文）",
      description: "宝玉的分享 · 精选译文全文订阅",
      example: "/baoyu/translations",
      async handler(ctx) {
        return buildSectionFeed(ctx, "translations", {
          title: "宝玉的分享 · 翻译",
          link: `${BASE_URL}/translations`,
          description: "宝玉的分享精选翻译文章全文订阅",
        });
      },
    },
  ],
});
