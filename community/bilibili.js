/// <reference path="../types/plugin-sdk.d.ts" />

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const RANK_RIDS = {
  "0": "全站",
  "1": "动画",
  "3": "音乐",
  "4": "游戏",
  "36": "知识",
  "188": "科技",
  "160": "生活",
  "119": "鬼畜",
  "181": "影视",
  "129": "舞蹈",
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

function buildHeaders(ctx) {
  const headers = {
    "User-Agent": UA,
    Referer: "https://www.bilibili.com/",
  };
  const cookie = String(ctx.settings.cookie || "").trim();
  if (cookie) headers.Cookie = cookie;
  return headers;
}

function mapVideoItem(v) {
  const bvid = v.bvid || "";
  const link = bvid
    ? `https://www.bilibili.com/video/${bvid}`
    : `https://www.bilibili.com/video/av${v.aid}`;
  const pic = String(v.pic || "").replace(/^http:\/\//i, "https://");
  const img = pic ? `<p><img src="${esc(pic)}" alt="" /></p>` : "";
  const desc = v.desc ? `<p>${esc(v.desc)}</p>` : "";
  const reason = v.rcmd_reason && v.rcmd_reason.content
    ? `<p><strong>推荐理由：</strong>${esc(v.rcmd_reason.content)}</p>`
    : "";
  const stat = v.stat
    ? `<p>播放 ${v.stat.view || 0} · 弹幕 ${v.stat.danmaku || 0} · 点赞 ${v.stat.like || 0}</p>`
    : "";
  return {
    title: String(v.title || ""),
    link,
    guid: bvid || `bili-${v.aid}`,
    author: (v.owner && v.owner.name) || v.author || "",
    pubDate: toIso(v.pubdate || v.created),
    category: v.tname ? [String(v.tname)] : [],
    description: img + reason + desc + stat,
  };
}

export default definePlugin({
  id: "bilibili",
  name: "哔哩哔哩",
  version: "1.0.0",
  group: "community",
  baseUrl: "https://www.bilibili.com",
  description: "B站全站/分区排行榜、每周必看与综合热门视频（参考 RSSHub）",
  settings: [
    {
      key: "cookie",
      label: "B站 Cookie（可选）",
      type: "password",
      description: "包含 SESSDATA 的 Cookie，排行榜与每周必看无需填写",
      default: "",
    },
  ],
  routes: [
    {
      path: "/popular",
      name: "综合热门",
      description: "B站当前综合热门视频",
      example: "/bilibili/popular",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://api.bilibili.com/x/web-interface/popular", {
            query: { ps: 25, pn: 1 },
            headers: buildHeaders(ctx),
          })
          .json();
        const list = (resp && resp.data && resp.data.list) || [];
        return {
          title: "哔哩哔哩 · 综合热门",
          link: "https://www.bilibili.com/v/popular/all",
          description: "哔哩哔哩综合热门视频",
          item: list.map(mapVideoItem),
        };
      },
    },
    {
      path: "/weekly",
      name: "每周必看",
      description: "B站最新一期每周必看精选视频",
      example: "/bilibili/weekly",
      async handler(ctx) {
        const headers = buildHeaders(ctx);
        const series = ctx.http
          .get("https://api.bilibili.com/x/web-interface/popular/series/list", { headers })
          .json();
        const latest = series && series.data && series.data.list && series.data.list[0];
        if (!latest || !latest.number) {
          throw new Error("未获取到每周必看期数");
        }
        const detail = ctx.http
          .get("https://api.bilibili.com/x/web-interface/popular/series/one", {
            query: { number: latest.number },
            headers,
          })
          .json();
        if (detail && detail.code && detail.code !== 0) {
          throw new Error(
            `B站每周必看触发风控（code ${detail.code}），请在插件设置中填写包含 SESSDATA 的 Cookie，或改用 /bilibili/popular 与 /bilibili/ranking/0`,
          );
        }
        const list = (detail && detail.data && detail.data.list) || [];
        return {
          title: `哔哩哔哩每周必看 · ${latest.name || latest.subject}`,
          link: "https://www.bilibili.com/v/popular/weekly",
          description: String(latest.subject || "哔哩哔哩每周必看"),
          item: list.map(mapVideoItem),
        };
      },
    },
    {
      path: "/ranking/:rid?",
      name: "分区排行榜",
      description: "B站全站或各分区热门排行榜",
      example: "/bilibili/ranking/0",
      parameters: {
        rid: "0（全站，默认）、1（动画）、4（游戏）、36（知识）、188（科技）、160（生活）、181（影视）",
      },
      async handler(ctx) {
        const rid = String(ctx.params.rid || "0").trim();
        const resp = ctx.http
          .get("https://api.bilibili.com/x/web-interface/ranking/v2", {
            query: { rid, type: "all" },
            headers: buildHeaders(ctx),
          })
          .json();
        const list = (resp && resp.data && resp.data.list) || [];
        const name = RANK_RIDS[rid] || `分区 ${rid}`;
        return {
          title: `哔哩哔哩排行榜 · ${name}`,
          link: "https://www.bilibili.com/v/popular/rank/all",
          description: `哔哩哔哩 ${name} 排行榜`,
          item: list.slice(0, 30).map(mapVideoItem),
        };
      },
    },
  ],
});
