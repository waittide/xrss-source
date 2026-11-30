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

function toIso(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return "";
  return new Date(n * 1000).toISOString();
}

function mapJuejinArticles(rawList) {
  return (Array.isArray(rawList) ? rawList : [])
    .map((entry) => {
      const info = (entry && entry.item_info) || entry || {};
      const a = info.article_info || {};
      if (!a.article_id) return null;
      const author = (info.author_user_info && info.author_user_info.user_name) || "";
      const tags = Array.isArray(info.tags)
        ? info.tags.map((t) => t && t.tag_name).filter(Boolean)
        : [];
      const cover = a.cover_image ? `<p><img src="${esc(a.cover_image)}" alt="" /></p>` : "";
      const brief = a.brief_content ? `<p>${esc(a.brief_content)}</p>` : "";
      return {
        title: String(a.title || ""),
        link: `https://juejin.cn/post/${a.article_id}`,
        guid: `juejin-${a.article_id}`,
        author,
        pubDate: toIso(a.ctime),
        category: tags,
        description: cover + brief,
      };
    })
    .filter(Boolean);
}

export default definePlugin({
  id: "juejin",
  name: "稀土掘金",
  version: "1.0.0",
  group: "programming",
  baseUrl: "https://juejin.cn",
  description: "稀土掘金分类推荐、标签热门与用户文章订阅（参考 RSSHub）",
  routes: [
    {
      path: "/category/:category?",
      name: "分类热门",
      description: "掘金技术分类推荐文章",
      example: "/juejin/category/frontend",
      parameters: {
        category: "all（综合，默认）、backend、frontend、android、ios、ai、freebie、career、article",
      },
      async handler(ctx) {
        const category = String(ctx.params.category || "all").trim();
        const headers = {
          "User-Agent": UA,
          "Content-Type": "application/json",
          Referer: "https://juejin.cn/",
        };
        if (category === "all" || category === "recommended") {
          const resp = ctx.http
            .post("https://api.juejin.cn/recommend_api/v1/article/recommend_all_feed", {
              headers,
              body: { id_type: 2, sort_type: 200, cursor: "0", limit: 20 },
            })
            .json();
          return {
            title: "掘金 · 综合推荐",
            link: "https://juejin.cn/",
            description: "稀土掘金综合推荐文章",
            item: mapJuejinArticles(resp && resp.data),
          };
        }

        const cats = ctx.http
          .get("https://api.juejin.cn/tag_api/v1/query_category_briefs", { headers })
          .json();
        const matched = (Array.isArray(cats && cats.data) ? cats.data : []).find(
          (c) => c && c.category_url === category,
        );
        if (!matched) {
          throw new Error(`未找到掘金分类：${category}`);
        }
        const resp = ctx.http
          .post("https://api.juejin.cn/recommend_api/v1/article/recommend_cate_feed", {
            headers,
            body: {
              id_type: 2,
              sort_type: 300,
              cate_id: matched.category_id,
              cursor: "0",
              limit: 20,
            },
          })
          .json();
        return {
          title: `掘金 · ${matched.category_name}`,
          link: `https://juejin.cn/${encodeURIComponent(category)}`,
          description: `稀土掘金 ${matched.category_name} 频道`,
          item: mapJuejinArticles(resp && resp.data),
        };
      },
    },
    {
      path: "/tag/:tag",
      name: "标签文章",
      description: "订阅指定掘金标签下的最新文章",
      example: "/juejin/tag/Rust",
      parameters: {
        tag: "标签名称，如 Rust、Vue.js、JavaScript",
      },
      async handler(ctx) {
        const tag = decodeURIComponent(ctx.params.tag || "").trim();
        const headers = {
          "User-Agent": UA,
          "Content-Type": "application/json",
          Referer: `https://juejin.cn/tag/${encodeURIComponent(tag)}`,
        };
        const tagResp = ctx.http
          .post("https://api.juejin.cn/tag_api/v1/query_tag_detail", {
            headers,
            body: { key_word: tag },
          })
          .json();
        const tagId = tagResp && tagResp.data && tagResp.data.tag_id;
        if (!tagId) {
          throw new Error(`未找到掘金标签：${tag}`);
        }
        const resp = ctx.http
          .post("https://api.juejin.cn/recommend_api/v1/article/recommend_tag_feed", {
            headers,
            body: { id_type: 2, cursor: "0", tag_ids: [tagId], sort_type: 300 },
          })
          .json();
        return {
          title: `掘金标签 · ${tag}`,
          link: `https://juejin.cn/tag/${encodeURIComponent(tag)}`,
          description: `掘金标签「${tag}」最新文章`,
          item: mapJuejinArticles(resp && resp.data),
        };
      },
    },
    {
      path: "/posts/:id",
      name: "作者文章",
      description: "订阅指定掘金用户的最新文章",
      example: "/juejin/posts/3051900006845944",
      parameters: {
        id: "用户 ID（用户主页 URL 中的数字）",
      },
      async handler(ctx) {
        const id = String(ctx.params.id || "").trim();
        const resp = ctx.http
          .post("https://api.juejin.cn/content_api/v1/article/query_list", {
            headers: {
              "User-Agent": UA,
              "Content-Type": "application/json",
              Referer: `https://juejin.cn/user/${encodeURIComponent(id)}/posts`,
            },
            body: { user_id: id, sort_type: 2, cursor: "0" },
          })
          .json();
        const list = Array.isArray(resp && resp.data) ? resp.data : [];
        const userName =
          (list[0] && list[0].author_user_info && list[0].author_user_info.user_name) || id;
        return {
          title: `${userName} · 掘金专栏`,
          link: `https://juejin.cn/user/${encodeURIComponent(id)}/posts`,
          description: `${userName} 在掘金发布的文章`,
          item: mapJuejinArticles(list),
        };
      },
    },
  ],
});
