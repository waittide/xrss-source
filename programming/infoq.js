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

function toIso(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return "";
  return new Date(n > 1e12 ? n : n * 1000).toISOString();
}

function mapInfoQ(list) {
  return (Array.isArray(list) ? list : [])
    .filter((it) => it && it.uuid)
    .slice(0, 25)
    .map((it) => {
      const link =
        it.type === 1
          ? `https://www.infoq.cn/article/${it.uuid}`
          : `https://www.infoq.cn/news/${it.uuid}`;
      const authors = Array.isArray(it.author)
        ? it.author.map((a) => a && a.nickname).filter(Boolean).join(", ")
        : "";
      const cover = it.article_cover
        ? `<p><img src="${esc(it.article_cover)}" alt="" /></p>`
        : "";
      const summary = it.article_summary
        ? `<p>${esc(it.article_summary)}</p>`
        : "";
      const topics = Array.isArray(it.topic)
        ? it.topic.map((t) => t && t.name).filter(Boolean)
        : [];
      return {
        title: String(it.article_title || ""),
        link,
        guid: `infoq-${it.uuid}`,
        author: authors,
        pubDate: toIso(it.publish_time),
        category: topics,
        description: cover + summary,
      };
    });
}

export default definePlugin({
  id: "infoq",
  name: "InfoQ 中文站",
  version: "1.0.0",
  group: "programming",
  baseUrl: "https://www.infoq.cn",
  description: "InfoQ 中文站首页推荐与指定话题技术文章（参考 RSSHub）",
  routes: [
    {
      path: "/recommend",
      name: "首页推荐",
      description: "InfoQ 中文站推荐文章与资讯",
      example: "/infoq/recommend",
      async handler(ctx) {
        const resp = ctx.http
          .post("https://www.infoq.cn/public/v1/my/recommond", {
            headers: {
              "User-Agent": UA,
              "Content-Type": "application/json",
              Referer: "https://www.infoq.cn/",
            },
            body: { size: 20 },
          })
          .json();
        return {
          title: "InfoQ · 推荐",
          link: "https://www.infoq.cn/",
          description: "InfoQ 中文站首页推荐",
          item: mapInfoQ(resp && resp.data),
        };
      },
    },
    {
      path: "/topic/:id",
      name: "话题文章",
      description: "InfoQ 指定话题下的最新技术文章",
      example: "/infoq/topic/1",
      parameters: {
        id: "话题数字 ID 或英文别名，如 1、ai",
      },
      async handler(ctx) {
        const paramId = String(ctx.params.id || "1").trim();
        const pageUrl = `https://www.infoq.cn/topic/${encodeURIComponent(paramId)}`;
        const headers = {
          "User-Agent": UA,
          "Content-Type": "application/json",
          Referer: pageUrl,
        };
        const infoBody = /^\d+$/.test(paramId)
          ? { id: Number.parseInt(paramId, 10) }
          : { alias: paramId };
        const infoResp = ctx.http
          .post("https://www.infoq.cn/public/v1/topic/getInfo", {
            headers,
            body: infoBody,
          })
          .json();
        const info = (infoResp && infoResp.data) || {};
        if (!info.id) {
          throw new Error(`未找到 InfoQ 话题：${paramId}`);
        }
        const resp = ctx.http
          .post("https://www.infoq.cn/public/v1/article/getList", {
            headers,
            body: { id: info.id, ptype: 0, size: 20, type: 0 },
          })
          .json();
        return {
          title: `InfoQ 话题 · ${info.name || paramId}`,
          link: pageUrl,
          description: String(info.desc || ""),
          item: mapInfoQ(resp && resp.data),
        };
      },
    },
  ],
});
