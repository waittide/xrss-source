/// <reference path="../types/plugin-sdk.d.ts" />

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const RANK_TYPES = {
  hot: { path: "hot", field: "hotRankList", name: "人气热榜" },
  collect: { path: "collect", field: "collectList", name: "综合收藏榜" },
  remark: { path: "remark", field: "remarkList", name: "热议榜" },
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
  return new Date(n > 1e12 ? n : n * 1000).toISOString();
}

export default definePlugin({
  id: "36kr",
  name: "36氪",
  version: "1.0.0",
  group: "news",
  baseUrl: "https://36kr.com",
  description: "36氪人气热榜、综合收藏榜与热议榜（参考 RSSHub）",
  routes: [
    {
      path: "/hot-list/:type?",
      name: "热门榜单",
      description: "获取 36氪人气热榜 / 收藏榜 / 热议榜",
      example: "/36kr/hot-list/hot",
      parameters: {
        type: "hot（人气热榜，默认）、collect（收藏榜）、remark（热议榜）",
      },
      async handler(ctx) {
        const key = String(ctx.params.type || "hot").toLowerCase();
        const cfg = RANK_TYPES[key] || RANK_TYPES.hot;
        const opts = {
          headers: {
            "User-Agent": UA,
            "Content-Type": "application/json",
            Origin: "https://36kr.com",
            Referer: "https://36kr.com/",
          },
          body: {
            partner_id: "web",
            param: { siteId: 1, platformId: 2 },
          },
        };
        let resp;
        try {
          resp = ctx.http
            .post(`https://gateway.36kr.com/api/mis/nav/home/nav/rank/${cfg.path}`, opts)
            .json();
        } catch {
          resp = ctx.http
            .post(`http://gateway.36kr.com/api/mis/nav/home/nav/rank/${cfg.path}`, opts)
            .json();
        }
        const raw = (resp && resp.data && (resp.data[cfg.field] || resp.data.hotRankList || resp.data.collectList)) || [];
        const item = (Array.isArray(raw) ? raw : []).map((row) => {
          const m = (row && row.templateMaterial) || row || {};
          const id = m.itemId || row.itemId;
          const img = m.widgetImage ? `<p><img src="${esc(m.widgetImage)}" alt="" /></p>` : "";
          const summary = m.summary ? `<p>${esc(m.summary)}</p>` : "";
          return {
            title: String(m.widgetTitle || "").replace(/<\/?em>/g, ""),
            link: `https://36kr.com/p/${id}`,
            guid: `36kr-${id}`,
            author: String(m.authorName || ""),
            pubDate: toIso(m.publishTime),
            description: img + summary,
          };
        });
        return {
          title: `36氪 · ${cfg.name}`,
          link: "https://36kr.com/hot-list/catalog",
          description: `36氪 ${cfg.name}`,
          item,
        };
      },
    },
  ],
});
