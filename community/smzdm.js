/// <reference path="../types/plugin-sdk.d.ts" />

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const RANK_LABELS = {
  "11": "全部品类",
  "12": "食品生鲜",
  "13": "电脑数码",
  "14": "运动户外",
  "15": "家用电器",
  "17": "白菜好价",
  "74": "服饰鞋包",
  "75": "日用百货",
  "23": "京东好价",
  "25": "天猫好价",
};

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toIso(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return "";
  return new Date(n * 1000).toISOString();
}

export default definePlugin({
  id: "smzdm",
  name: "什么值得买",
  version: "1.0.0",
  group: "community",
  baseUrl: "https://www.smzdm.com",
  description: "什么值得买关键词好价追踪与品类排行榜（参考 RSSHub）",
  routes: [
    {
      path: "/keyword/:keyword",
      name: "关键词好价",
      description: "按关键词实时追踪什么值得买最新好价爆料",
      example: "/smzdm/keyword/iPhone",
      parameters: {
        keyword: "商品关键词，如 iPhone、显卡、咖啡",
      },
      async handler(ctx) {
        const keyword = decodeURIComponent(ctx.params.keyword || "").trim();
        const resp = ctx.http
          .get("https://api.smzdm.com/v1/list", {
            query: {
              keyword,
              order: "time",
              type: "good_price",
              offset: 0,
              limit: 25,
            },
            headers: { "User-Agent": UA },
          })
          .json();
        const rows = (resp && resp.data && resp.data.rows) || [];
        const item = rows
          .filter((r) => r && r.article_url && r.article_title)
          .map((r) => {
            const title = [r.article_title, r.article_price].filter(Boolean).join(" · ");
            const parts = [];
            if (r.article_pic) {
              parts.push(`<p><img src="${esc(r.article_pic)}" alt="" /></p>`);
            }
            if (r.article_mall || r.article_price) {
              parts.push(
                `<p><strong>${esc([r.article_mall, r.article_price].filter(Boolean).join(" · "))}</strong></p>`,
              );
            }
            const cats = Array.isArray(r.article_category)
              ? r.article_category.map((c) => c && c.title).filter(Boolean)
              : [];
            return {
              title,
              link: String(r.article_url),
              guid: `smzdm-${r.article_id || r.article_url}`,
              author: String(r.article_referrals || ""),
              pubDate: toIso(r.publish_date_lt),
              category: cats,
              description: parts.join(""),
            };
          });
        return {
          title: `什么值得买 · ${keyword}`,
          link: `https://search.smzdm.com/?c=home&s=${encodeURIComponent(keyword)}&order=time`,
          description: `什么值得买关键词「${keyword}」最新好价`,
          item,
        };
      },
    },
    {
      path: "/ranking/:rankId?/:hour?",
      name: "好价排行榜",
      description: "什么值得买品类/电商好价热门排行榜",
      example: "/smzdm/ranking/11/2",
      parameters: {
        rankId: "11（全部，默认）、13（电脑数码）、15（家电）、12（食品）、17（白菜）、23（京东）、25（天猫）",
        hour: "时间跨度：2（3小时，默认）、12（12小时）、24（24小时）",
      },
      async handler(ctx) {
        const rankId = String(ctx.params.rankId || "11").trim();
        const hour = String(ctx.params.hour || "2").trim();
        const rankType = rankId === "23" || rankId === "25" ? "dianshang" : "pinlei";
        const resp = ctx.http
          .get("https://www.smzdm.com/top/json_more", {
            query: { rank_type: rankType, rank_id: rankId, hour },
            headers: { "User-Agent": UA, Referer: "https://www.smzdm.com/top/" },
          })
          .json();
        const rawList = (resp && resp.data && resp.data.list) || [];
        const flat = [];
        for (const group of Array.isArray(rawList) ? rawList : []) {
          if (Array.isArray(group)) {
            for (const x of group) flat.push(x);
          } else if (group) {
            flat.push(group);
          }
        }
        const item = flat
          .filter((r) => r && r.article_title && r.article_url)
          .slice(0, 25)
          .map((r) => {
            const title = [r.article_title, r.article_price].filter(Boolean).join(" · ");
            const img = r.article_pic ? `<p><img src="${esc(r.article_pic)}" alt="" /></p>` : "";
            const meta = r.article_mall ? `<p>${esc(r.article_mall)}</p>` : "";
            return {
              title,
              link: String(r.article_url),
              guid: `smzdm-rank-${r.article_id || r.article_url}`,
              description: img + meta,
            };
          });
        const label = RANK_LABELS[rankId] || `榜单 ${rankId}`;
        return {
          title: `什么值得买排行榜 · ${label}`,
          link: "https://www.smzdm.com/top/",
          description: `什么值得买 ${label} 好价排行榜`,
          item,
        };
      },
    },
  ],
});
