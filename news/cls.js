/// <reference path="../types/plugin-sdk.d.ts" />

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

// Precomputed MD5(SHA1("appName=CailianpressWeb&os=web&sv=8.7.9")) matching RSSHub cls/utils.ts
const CLS_QUERY = {
  appName: "CailianpressWeb",
  os: "web",
  sv: "8.7.9",
  sign: "10bdc2da403ad7415bb639aa22dc6cd3",
};

const DEPTH_CATEGORIES = {
  "1000": "头条",
  "1003": "股市",
  "1135": "港股",
  "1007": "环球",
  "1005": "公司",
  "1118": "券商",
  "1110": "基金",
  "1006": "地产",
  "1032": "金融",
  "1119": "汽车",
  "1111": "科创",
  "1127": "创业板",
  "1160": "品见",
  "1124": "期货",
  "1176": "投教",
};

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toIso(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return "";
  return new Date(n * 1000).toISOString();
}

function shouldFetchFull(ctx) {
  if (ctx.query.full === "0" || ctx.query.full === "false") return false;
  if (typeof ctx.settings.fetchFullText === "boolean") return ctx.settings.fetchFullText;
  return String(ctx.settings.fetchFullText || "false") === "true";
}

function fetchDetailHtml(ctx, link, fallback) {
  try {
    const html = ctx.http.get(link, { headers: { "User-Agent": UA } }).text();
    const nextJson = ctx.html.text(html, "script#__NEXT_DATA__");
    if (!nextJson) return fallback;
    const detail = JSON.parse(nextJson).props.pageProps.articleDetail;
    if (detail && detail.content) return String(detail.content);
    return fallback;
  } catch {
    return fallback;
  }
}

export default definePlugin({
  id: "cls",
  name: "财联社",
  version: "1.0.0",
  group: "news",
  baseUrl: "https://www.cls.cn",
  description: "财联社热门文章排行榜与财经深度频道（参考 RSSHub）",
  settings: [
    {
      key: "fetchFullText",
      label: "抓取文章全文",
      type: "switch",
      description: "开启后抓取每篇深度报道全文（最多 10 篇）；关闭后仅返回导语与封面",
      default: false,
    },
  ],
  routes: [
    {
      path: "/hot",
      name: "热门文章排行",
      description: "财联社热门文章排行榜",
      example: "/cls/hot",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://www.cls.cn/v2/article/hot/list", {
            query: CLS_QUERY,
            headers: { "User-Agent": UA, Referer: "https://www.cls.cn/" },
          })
          .json();
        const full = shouldFetchFull(ctx);
        const list = (Array.isArray(resp && resp.data) ? resp.data : [])
          .slice()
          .sort((a, b) => Number(b.ctime || 0) - Number(a.ctime || 0))
          .slice(0, full ? 10 : 25);
        const item = list.map((it) => {
          const link = `https://www.cls.cn/detail/${it.id}`;
          const img = it.img ? `<p><img src="${esc(it.img)}" alt="" /></p>` : "";
          const fallback = img + (it.brief ? `<p>${esc(it.brief)}</p>` : "");
          return {
            title: String(it.title || it.brief || ""),
            link,
            guid: `cls-${it.id}`,
            author: String(it.author || "财联社"),
            pubDate: toIso(it.ctime),
            description: full ? fetchDetailHtml(ctx, link, fallback) : fallback,
          };
        });
        return {
          title: "财联社 · 热门文章",
          link: "https://www.cls.cn/",
          description: "财联社热门文章排行榜",
          item,
        };
      },
    },
    {
      path: "/depth/:category?",
      name: "深度频道",
      description: "财联社各财经深度频道报道",
      example: "/cls/depth/1000",
      parameters: {
        category: "1000（头条，默认）、1003（股市）、1135（港股）、1007（环球）、1005（公司）、1111（科创）",
      },
      async handler(ctx) {
        const cat = String(ctx.params.category || "1000");
        const safeCat = DEPTH_CATEGORIES[cat] ? cat : "1000";
        const catName = DEPTH_CATEGORIES[safeCat];
        const resp = ctx.http
          .get(`https://www.cls.cn/v3/depth/home/assembled/${safeCat}`, {
            query: CLS_QUERY,
            headers: { "User-Agent": UA, Referer: `https://www.cls.cn/depth?id=${safeCat}` },
          })
          .json();
        const data = (resp && resp.data) || {};
        const merged = [
          ...(Array.isArray(data.top_article) ? data.top_article : []),
          ...(Array.isArray(data.depth_list) ? data.depth_list : []),
        ];
        const seen = new Set();
        const unique = merged.filter((a) => {
          if (!a || !a.id || seen.has(a.id)) return false;
          seen.add(a.id);
          return true;
        });
        const full = shouldFetchFull(ctx);
        const list = unique
          .sort((a, b) => Number(b.ctime || 0) - Number(a.ctime || 0))
          .slice(0, full ? 10 : 25);
        const item = list.map((it) => {
          const link = `https://www.cls.cn/detail/${it.id}`;
          const img = it.image ? `<p><img src="${esc(it.image)}" alt="" /></p>` : "";
          const fallback = img + (it.brief ? `<p>${esc(it.brief)}</p>` : "");
          return {
            title: String(it.title || it.brief || ""),
            link,
            guid: `cls-${it.id}`,
            author: String(it.source || "财联社"),
            pubDate: toIso(it.ctime),
            category: Array.isArray(it.article_tag)
              ? it.article_tag.map((t) => t && t.name).filter(Boolean)
              : [],
            description: full ? fetchDetailHtml(ctx, link, fallback) : fallback,
          };
        });
        return {
          title: `财联社深度 · ${catName}`,
          link: `https://www.cls.cn/depth?id=${safeCat}`,
          description: `财联社 ${catName} 深度资讯`,
          item,
        };
      },
    },
  ],
});
