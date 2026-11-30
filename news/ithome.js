/// <reference path="../types/plugin-sdk.d.ts" />

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const RANK_CONFIG = {
  "24h": { id: "d-1", title: "日榜" },
  "7days": { id: "d-2", title: "周榜" },
  monthly: { id: "d-3", title: "月榜" },
};

const CAT_CONFIG = {
  it: "IT 资讯",
  soft: "软件之家",
  win10: "Win10 之家",
  win11: "Win11 之家",
  iphone: "iPhone 之家",
  ipad: "iPad 之家",
  android: "Android 之家",
  digi: "数码之家",
  next: "智能时代",
};

function shouldFetchFull(ctx) {
  if (ctx.query.full === "0" || ctx.query.full === "false") return false;
  if (typeof ctx.settings.fetchFullText === "boolean") return ctx.settings.fetchFullText;
  return String(ctx.settings.fetchFullText || "true") !== "false";
}

function fixLazyImages(html) {
  return String(html || "").replace(
    /<img([^>]*?)data-original="([^"]+)"([^>]*)>/gi,
    (_m, pre, orig, post) => {
      const cleaned = (pre + post).replace(/\bsrc="[^"]*"/gi, "");
      return `<img${cleaned} src="${orig}">`;
    },
  );
}

function fetchDetail(ctx, link) {
  try {
    const html = ctx.http.get(link, { headers: { "User-Agent": UA } }).text();
    const body = fixLazyImages(ctx.html.html(html, "#paragraph"));
    const pubText = ctx.html.text(html, "#pubtime_baidu");
    const author = ctx.html.text(html, "#author_baidu strong");
    let pubDate = "";
    if (pubText) {
      const parsed = Date.parse(pubText.replace(/\//g, "-") + "+08:00");
      if (!Number.isNaN(parsed)) pubDate = new Date(parsed).toISOString();
    }
    return { description: body, pubDate, author };
  } catch {
    return { description: "", pubDate: "", author: "" };
  }
}

export default definePlugin({
  id: "ithome",
  name: "IT之家",
  version: "1.0.0",
  group: "news",
  baseUrl: "https://www.ithome.com",
  description: "IT之家日榜/周榜/月榜与各科技分类资讯（参考 RSSHub）",
  settings: [
    {
      key: "fetchFullText",
      label: "抓取文章全文",
      type: "switch",
      description: "开启后抓取每篇文章的正文（最多 10 篇）；关闭后仅返回标题与链接",
      default: true,
    },
  ],
  routes: [
    {
      path: "/ranking/:type?",
      name: "热榜",
      description: "IT之家 24 小时日榜、7 天周榜与月榜",
      example: "/ithome/ranking/24h",
      parameters: {
        type: "24h（日榜，默认）、7days（周榜）、monthly（月榜）",
      },
      async handler(ctx) {
        const type = String(ctx.params.type || "24h");
        const cfg = RANK_CONFIG[type] || RANK_CONFIG["24h"];
        const html = ctx.http
          .get("https://www.ithome.com/block/rank.html", { headers: { "User-Agent": UA } })
          .text();
        const full = shouldFetchFull(ctx);
        const nodes = ctx.html.select(html, `#${cfg.id} > li`).slice(0, full ? 10 : 20);
        const item = nodes
          .map((li) => {
            const title = ctx.html.text(li, "a");
            const href = ctx.html.attr(li, "a", "href");
            const link = ctx.html.resolveUrl("https://www.ithome.com/", href);
            if (!title || !link) return null;
            const detail = full ? fetchDetail(ctx, link) : { description: "", pubDate: "", author: "" };
            return {
              title,
              link,
              guid: link,
              author: detail.author,
              pubDate: detail.pubDate,
              description: detail.description,
            };
          })
          .filter(Boolean);
        return {
          title: `IT之家 · ${cfg.title}`,
          link: "https://www.ithome.com/",
          description: `IT之家 ${cfg.title}`,
          item,
        };
      },
    },
    {
      path: "/category/:caty?",
      name: "分类资讯",
      description: "IT之家各频道分类最新资讯",
      example: "/ithome/category/it",
      parameters: {
        caty: "it（默认）、soft、win10、win11、iphone、ipad、android、digi、next",
      },
      async handler(ctx) {
        const caty = String(ctx.params.caty || "it").toLowerCase();
        const name = CAT_CONFIG[caty] || CAT_CONFIG.it;
        const safeCaty = CAT_CONFIG[caty] ? caty : "it";
        const pageUrl = `https://${safeCaty}.ithome.com/`;
        const html = ctx.http.get(pageUrl, { headers: { "User-Agent": UA } }).text();
        const full = shouldFetchFull(ctx);
        const links = ctx.html
          .select(html, "#list > div.fl > ul > li > div > h2 > a")
          .slice(0, full ? 10 : 20);
        const item = links
          .map((el) => {
            const title = ctx.html.text(el);
            const href = ctx.html.attr(el, "a", "href");
            const link = ctx.html.resolveUrl(pageUrl, href);
            if (!title || !link) return null;
            const detail = full ? fetchDetail(ctx, link) : { description: "", pubDate: "", author: "" };
            return {
              title,
              link,
              guid: link,
              author: detail.author,
              pubDate: detail.pubDate,
              description: detail.description,
            };
          })
          .filter(Boolean);
        return {
          title: `IT之家 · ${name}`,
          link: pageUrl,
          description: `IT之家 ${name}`,
          item,
        };
      },
    },
  ],
});
