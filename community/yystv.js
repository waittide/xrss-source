/// <reference path="../types/plugin-sdk.d.ts" />

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const CATEGORIES = {
  recommend: "推荐",
  news: "新闻",
  video: "视频",
  culture: "文化",
  interest: "趣闻",
  history: "史话",
  review: "评测",
  industry: "行业",
  hardware: "硬件",
};

function shouldFetchFull(ctx) {
  if (ctx.query.full === "0" || ctx.query.full === "false") return false;
  if (typeof ctx.settings.fetchFullText === "boolean") return ctx.settings.fetchFullText;
  return String(ctx.settings.fetchFullText || "true") !== "false";
}

function parseYystvPage(ctx, pageUrl) {
  const html = ctx.http.get(pageUrl, { headers: { "User-Agent": UA } }).text();
  const full = shouldFetchFull(ctx);
  const cards = ctx.html.select(html, ".articles-item").slice(0, full ? 10 : 20);
  const items = cards
    .map((card) => {
      const title = ctx.html.text(card, ".articles-title");
      const href = ctx.html.attr(card, ".articles-link", "href");
      const link = ctx.html.resolveUrl("https://www.yystv.cn", href);
      const author = ctx.html.text(card, ".article-meta .flex-1");
      const brief = ctx.html.text(card, ".article-brief");
      if (!title || !link) return null;

      let description = brief ? `<p>${brief}</p>` : "";
      if (full) {
        try {
          const detailHtml = ctx.http.get(link, { headers: { "User-Agent": UA } }).text();
          const body = ctx.html.html(detailHtml, "#main section.article-section .doc-content > div");
          if (body) description = body;
        } catch {
          // keep brief fallback
        }
      }
      return {
        title,
        link,
        guid: link,
        author,
        description,
      };
    })
    .filter(Boolean);
  return items;
}

export default definePlugin({
  id: "yystv",
  name: "游研社",
  version: "1.0.0",
  group: "community",
  baseUrl: "https://www.yystv.cn",
  description: "游研社全部文章与游戏文化/新闻/史话/评测频道（参考 RSSHub）",
  settings: [
    {
      key: "fetchFullText",
      label: "抓取文章全文",
      type: "switch",
      description: "开启后抓取每篇完整正文（最多 10 篇）；关闭后仅返回摘要",
      default: true,
    },
  ],
  routes: [
    {
      path: "/docs",
      name: "全部文章",
      description: "游研社最新全部文章",
      example: "/yystv/docs",
      async handler(ctx) {
        return {
          title: "游研社 · 全部文章",
          link: "https://www.yystv.cn/docs",
          description: "游研社最新游戏文章与文化专栏",
          item: parseYystvPage(ctx, "https://www.yystv.cn/docs"),
        };
      },
    },
    {
      path: "/category/:category?",
      name: "分类频道",
      description: "游研社指定栏目文章",
      example: "/yystv/category/culture",
      parameters: {
        category: "recommend（默认）、news、culture、interest、history、review、industry、hardware",
      },
      async handler(ctx) {
        const cat = String(ctx.params.category || "recommend").toLowerCase();
        const safeCat = CATEGORIES[cat] ? cat : "recommend";
        const url = `https://www.yystv.cn/b/${safeCat}`;
        return {
          title: `游研社 · ${CATEGORIES[safeCat]}`,
          link: url,
          description: `游研社 ${CATEGORIES[safeCat]} 频道`,
          item: parseYystvPage(ctx, url),
        };
      },
    },
  ],
});
