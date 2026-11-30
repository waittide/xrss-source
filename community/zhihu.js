/// <reference path="../types/plugin-sdk.d.ts" />

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shouldFetchFull(ctx) {
  if (ctx.query.full === "0" || ctx.query.full === "false") return false;
  if (typeof ctx.settings.fetchFullText === "boolean") return ctx.settings.fetchFullText;
  return String(ctx.settings.fetchFullText || "true") !== "false";
}

function buildZhihuHeaders(ctx, referer) {
  const headers = {
    "User-Agent": UA,
    Referer: referer || "https://www.zhihu.com/",
  };
  const cookie = String(ctx.settings.cookie || "").trim();
  if (cookie) {
    headers.Cookie = cookie;
  }
  return headers;
}

export default definePlugin({
  id: "zhihu",
  name: "知乎",
  version: "1.0.0",
  group: "community",
  baseUrl: "https://www.zhihu.com",
  description: "知乎热榜、知乎日报全文与专栏文章（专栏可配 Cookie，参考 RSSHub）",
  settings: [
    {
      key: "fetchFullText",
      label: "知乎日报抓取全文",
      type: "switch",
      description: "开启后自动抓取知乎日报每篇完整正文",
      default: true,
    },
    {
      key: "cookie",
      label: "知乎 Cookie（可选）",
      type: "password",
      description: "订阅知乎专栏等需要登录态的接口时填写，热榜与日报无需填写",
      default: "",
    },
  ],
  routes: [
    {
      path: "/hot",
      name: "知乎热榜",
      description: "知乎全站实时热榜",
      example: "/zhihu/hot",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://www.zhihu.com/api/v3/feed/topstory/hot-list-web", {
            query: { limit: 50, desktop: "true" },
            headers: buildZhihuHeaders(ctx, "https://www.zhihu.com/hot"),
          })
          .json();
        const list = Array.isArray(resp && resp.data) ? resp.data : [];
        const item = list.map((row) => {
          const target = row.target || {};
          const title = (target.title_area && target.title_area.text) || target.title || "";
          const excerpt = (target.excerpt_area && target.excerpt_area.text) || "";
          const metrics = (target.metrics_area && target.metrics_area.text) || "";
          const img = (target.image_area && target.image_area.url) || "";
          const link = (target.link && target.link.url) || "https://www.zhihu.com/hot";
          const parts = [];
          if (img) parts.push(`<p><img src="${esc(img)}" alt="" /></p>`);
          if (excerpt) parts.push(`<p>${esc(excerpt)}</p>`);
          if (metrics) parts.push(`<p><strong>${esc(metrics)}</strong></p>`);
          return {
            title,
            link,
            guid: String(row.card_id || row.id || link),
            description: parts.join(""),
          };
        });
        return {
          title: "知乎 · 热榜",
          link: "https://www.zhihu.com/hot",
          description: "知乎全站热榜",
          item,
        };
      },
    },
    {
      path: "/daily",
      name: "知乎日报",
      description: "知乎日报每日精选文章",
      example: "/zhihu/daily",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://news-at.zhihu.com/api/4/news/latest", {
            headers: { "User-Agent": UA },
          })
          .json();
        const stories = Array.isArray(resp && resp.stories) ? resp.stories : [];
        const full = shouldFetchFull(ctx);
        const item = stories.slice(0, full ? 10 : 20).map((s) => {
          let description = "";
          if (full) {
            try {
              const detail = ctx.http
                .get(`https://news-at.zhihu.com/api/4/news/${s.id}`, {
                  headers: { "User-Agent": UA },
                })
                .json();
              const cover = detail.image
                ? `<p><img src="${esc(detail.image)}" alt="" /></p>`
                : "";
              description = cover + String(detail.body || "");
            } catch {
              // fallback below
            }
          }
          if (!description) {
            const img = Array.isArray(s.images) && s.images[0]
              ? `<p><img src="${esc(s.images[0])}" alt="" /></p>`
              : "";
            description = img + (s.hint ? `<p>${esc(s.hint)}</p>` : "");
          }
          return {
            title: String(s.title || ""),
            link: String(s.url || `https://daily.zhihu.com/story/${s.id}`),
            guid: `zhihu-daily-${s.id}`,
            author: String(s.hint || "知乎日报"),
            description,
          };
        });
        return {
          title: "知乎日报",
          link: "https://daily.zhihu.com/",
          description: "每天三次，每次七分钟",
          item,
        };
      },
    },
    {
      path: "/zhuanlan/:id",
      name: "知乎专栏",
      description: "订阅知乎专栏最新文章（建议在插件设置中填写 Cookie）",
      example: "/zhihu/zhuanlan/c_1261258401923026944",
      parameters: {
        id: "专栏 ID（zhuanlan.zhihu.com/<id>）",
      },
      async handler(ctx) {
        const id = String(ctx.params.id || "").trim();
        const resp = ctx.http.get(
          `https://www.zhihu.com/api/v4/columns/${encodeURIComponent(id)}/items`,
          {
            query: { limit: 20 },
            headers: buildZhihuHeaders(ctx, `https://zhuanlan.zhihu.com/${encodeURIComponent(id)}`),
          },
        );
        if (resp.status >= 400) {
          throw new Error(`知乎专栏请求失败（HTTP ${resp.status}），请在插件设置中填写知乎 Cookie`);
        }
        const list = Array.isArray(resp.json().data) ? resp.json().data : [];
        const item = list.map((a) => ({
          title: String(a.title || ""),
          link: String(a.url || `https://zhuanlan.zhihu.com/p/${a.id}`),
          guid: `zhihu-article-${a.id}`,
          author: (a.author && a.author.name) || "",
          pubDate: a.created ? new Date(Number(a.created) * 1000).toISOString() : "",
          description: String(a.content || a.excerpt || ""),
        }));
        return {
          title: `知乎专栏 · ${id}`,
          link: `https://zhuanlan.zhihu.com/${encodeURIComponent(id)}`,
          description: `知乎专栏 ${id}`,
          item,
        };
      },
    },
  ],
});
