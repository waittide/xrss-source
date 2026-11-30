/// <reference path="../types/plugin-sdk.d.ts" />

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Referer: "https://sspai.com/",
};

function resolveCdnImage(pathOrUrl) {
  if (!pathOrUrl) return "";
  const raw = String(pathOrUrl).trim();
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  return "https://cdnfile.sspai.com/" + raw.replace(/^\/+/, "");
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveLimit(ctx, fetchFullText) {
  const raw = Number.parseInt(String(ctx.query.limit || ctx.settings.limit || "10"), 10);
  const parsed = Number.isFinite(raw) && raw > 0 ? raw : 10;
  return fetchFullText ? Math.min(parsed, 10) : Math.min(parsed, 20);
}

function shouldFetchFullText(ctx) {
  if (ctx.query.full === "0" || ctx.query.full === "false") return false;
  if (ctx.query.full === "1" || ctx.query.full === "true") return true;
  if (typeof ctx.settings.fetchFullText === "boolean") return ctx.settings.fetchFullText;
  return String(ctx.settings.fetchFullText || "true") !== "false";
}

function toIsoDate(tsSeconds) {
  const n = Number(tsSeconds);
  if (!Number.isFinite(n) || n <= 0) return "";
  return new Date(n * 1000).toISOString();
}

function buildFallbackSummary(item) {
  const parts = [];
  const banner = resolveCdnImage(item.banner || item.promote_image);
  if (banner) {
    parts.push(`<p><img src="${escapeHtml(banner)}" alt="" /></p>`);
  }
  if (item.summary) {
    parts.push(`<p>${escapeHtml(item.summary)}</p>`);
  }
  return parts.join("");
}

function fetchArticleHtml(ctx, item) {
  const detailUrl = item.slug
    ? `https://sspai.com/api/v1/member/article/single/info/get?slug=${encodeURIComponent(item.slug)}&view=second&support_webp=true`
    : `https://sspai.com/api/v1/article/info/get?id=${encodeURIComponent(String(item.id))}&view=second&support_webp=true`;

  try {
    const resp = ctx.http.get(detailUrl, { headers: DEFAULT_HEADERS });
    const data = resp.json().data;
    if (!data) return buildFallbackSummary(item);

    let html = "";
    const banner = resolveCdnImage(data.promote_image || data.banner || item.banner);
    if (banner) {
      html += `<p><img src="${escapeHtml(banner)}" alt="" /></p>`;
    }
    if (Array.isArray(data.body_extends) && data.body_extends.length > 0) {
      for (const ext of data.body_extends) {
        if (ext && ext.title) {
          html += `<h2>${escapeHtml(ext.title)}</h2>`;
        }
        if (ext && ext.body) {
          html += String(ext.body);
        }
      }
    }
    if (data.body) {
      html += String(data.body);
    } else if (data.summary || item.summary) {
      html += `<p>${escapeHtml(data.summary || item.summary)}</p>`;
    }
    return html || buildFallbackSummary(item);
  } catch {
    return buildFallbackSummary(item);
  }
}

function mapArticles(ctx, list, timeField) {
  const fetchFull = shouldFetchFullText(ctx);
  const limit = resolveLimit(ctx, fetchFull);
  const sliced = (Array.isArray(list) ? list : []).slice(0, limit);

  return sliced.map((item) => {
    const description = fetchFull ? fetchArticleHtml(ctx, item) : buildFallbackSummary(item);
    const categories = Array.isArray(item.tags)
      ? item.tags.map((t) => (t && t.title ? String(t.title) : "")).filter(Boolean)
      : [];
    return {
      title: String(item.title || ""),
      link: `https://sspai.com/post/${item.id}`,
      guid: `sspai-post-${item.id}`,
      author: (item.author && item.author.nickname) || "",
      pubDate: toIsoDate(item[timeField] || item.released_time || item.released_at),
      category: categories,
      description,
    };
  });
}

export default definePlugin({
  id: "sspai",
  name: "少数派",
  version: "1.0.0",
  group: "news",
  baseUrl: "https://sspai.com",
  description: "少数派首页、Matrix、标签、专栏、专题、作者与付费栏目订阅（参考 RSSHub）",
  settings: [
    {
      key: "fetchFullText",
      label: "抓取文章全文",
      type: "switch",
      description: "开启后拉取每篇文章的完整正文与题图；关闭后仅返回摘要与封面",
      default: true,
    },
    {
      key: "limit",
      label: "单次拉取数量",
      type: "text",
      description: "开启全文抓取时最多拉取 10 篇，关闭时最多拉取 20 篇",
      default: "10",
    },
  ],
  routes: [
    {
      path: "/index",
      name: "首页",
      description: "少数派首页最新推荐文章",
      example: "/sspai/index",
      async handler(ctx) {
        const fetchFull = shouldFetchFullText(ctx);
        const limit = resolveLimit(ctx, fetchFull);
        const resp = ctx.http
          .get("https://sspai.com/api/v1/article/index/page/get", {
            query: { limit, offset: 0, created_at: 0 },
            headers: DEFAULT_HEADERS,
          })
          .json();
        return {
          title: "少数派",
          link: "https://sspai.com",
          description: "少数派首页推荐文章",
          item: mapArticles(ctx, resp.data, "released_time"),
        };
      },
    },
    {
      path: "/matrix",
      name: "Matrix 精选",
      description: "少数派 Matrix 社区精选文章",
      example: "/sspai/matrix",
      async handler(ctx) {
        const fetchFull = shouldFetchFullText(ctx);
        const limit = resolveLimit(ctx, fetchFull);
        const resp = ctx.http
          .get("https://sspai.com/api/v1/articles", {
            query: {
              offset: 0,
              limit,
              is_matrix: 1,
              sort: "matrix_at",
              include_total: "false",
            },
            headers: DEFAULT_HEADERS,
          })
          .json();
        return {
          title: "少数派 · Matrix",
          link: "https://sspai.com/matrix",
          description: "少数派 Matrix 社区精选",
          item: mapArticles(ctx, resp.list, "released_at"),
        };
      },
    },
    {
      path: "/tag/:keyword",
      name: "标签订阅",
      description: "订阅指定标签下的少数派文章",
      example: "/sspai/tag/Apple",
      parameters: {
        keyword: "标签关键词，例如 Apple、效率、AI",
      },
      async handler(ctx) {
        const keyword = decodeURIComponent(ctx.params.keyword || "").trim();
        const fetchFull = shouldFetchFullText(ctx);
        const limit = resolveLimit(ctx, fetchFull);
        const resp = ctx.http
          .get("https://sspai.com/api/v1/articles", {
            query: {
              offset: 0,
              limit,
              has_tag: 1,
              tag: keyword,
              include_total: "false",
            },
            headers: {
              ...DEFAULT_HEADERS,
              Referer: `https://sspai.com/tag/${encodeURIComponent(keyword)}`,
            },
          })
          .json();
        return {
          title: `少数派标签 · ${keyword}`,
          link: `https://sspai.com/tag/${encodeURIComponent(keyword)}`,
          description: `标签「${keyword}」下的最新文章`,
          item: mapArticles(ctx, resp.list, "released_at"),
        };
      },
    },
    {
      path: "/column/:id",
      name: "专栏",
      description: "订阅少数派指定专栏的文章更新",
      example: "/sspai/column/262",
      parameters: {
        id: "专栏 ID（可在专栏页面 URL 中查看）",
      },
      async handler(ctx) {
        const id = String(ctx.params.id || "").trim();
        const columnUrl = `https://sspai.com/column/${encodeURIComponent(id)}`;
        const headers = { ...DEFAULT_HEADERS, Referer: columnUrl };
        const info = ctx.http
          .get(`https://sspai.com/api/v1/special_columns/${encodeURIComponent(id)}`, {
            headers,
          })
          .json();
        const fetchFull = shouldFetchFullText(ctx);
        const limit = resolveLimit(ctx, fetchFull);
        const resp = ctx.http
          .get("https://sspai.com/api/v1/articles", {
            query: {
              offset: 0,
              limit,
              special_column_ids: id,
              include_total: "false",
            },
            headers,
          })
          .json();
        return {
          title: `少数派专栏 · ${info.title || id}`,
          link: columnUrl,
          description: info.intro || "",
          item: mapArticles(ctx, resp.list, "released_at"),
        };
      },
    },
    {
      path: "/topic/:id",
      name: "专题文章",
      description: "订阅少数派指定专题内的文章更新",
      example: "/sspai/topic/250",
      parameters: {
        id: "专题 ID（可在专题页面 URL 中查看）",
      },
      async handler(ctx) {
        const id = String(ctx.params.id || "").trim();
        const fetchFull = shouldFetchFullText(ctx);
        const limit = resolveLimit(ctx, fetchFull);
        const resp = ctx.http
          .get("https://sspai.com/api/v1/articles", {
            query: {
              offset: 0,
              limit,
              topic_id: id,
              sort: "created_at",
              include_total: "false",
            },
            headers: DEFAULT_HEADERS,
          })
          .json();
        const list = Array.isArray(resp.list) ? resp.list : [];
        const firstTopic = list[0] && Array.isArray(list[0].topics) ? list[0].topics[0] : null;
        return {
          title: `少数派专题 · ${(firstTopic && firstTopic.title) || id}`,
          link: `https://sspai.com/topic/${encodeURIComponent(id)}`,
          description: (firstTopic && firstTopic.intro) || "",
          item: mapArticles(ctx, list, "released_at"),
        };
      },
    },
    {
      path: "/topics",
      name: "专题广场",
      description: "少数派专题广场新专题上线推送",
      example: "/sspai/topics",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://sspai.com/api/v1/topics", {
            query: { offset: 0, limit: 20, include_total: "false" },
            headers: DEFAULT_HEADERS,
          })
          .json();
        const list = Array.isArray(resp.list) ? resp.list : [];
        const item = list.map((t) => {
          const banner = resolveCdnImage(t.banner);
          const imgHtml = banner ? `<p><img src="${escapeHtml(banner)}" alt="" /></p>` : "";
          return {
            title: String(t.title || ""),
            link: `https://sspai.com/topic/${t.id}`,
            guid: `sspai-topic-${t.id}`,
            author: (t.author && t.author.nickname) || "",
            pubDate: toIsoDate(t.released_at),
            description: imgHtml + (t.intro ? `<p>${escapeHtml(t.intro)}</p>` : ""),
          };
        });
        return {
          title: "少数派 · 专题广场",
          link: "https://sspai.com/topics",
          description: "少数派最新上线专题",
          item,
        };
      },
    },
    {
      path: "/author/:id",
      name: "作者文章",
      description: "订阅少数派指定作者发布的最新文章",
      example: "/sspai/author/796518",
      parameters: {
        id: "作者数字 ID 或主页 slug（如 sspai.com/u/<slug>/posts 中的 slug）",
      },
      async handler(ctx) {
        const rawId = String(ctx.params.id || "").trim();
        let authorId = rawId;
        if (!/^\d+$/.test(rawId)) {
          const userInfo = ctx.http
            .get("https://sspai.com/api/v1/user/slug/info/get", {
              query: { slug: rawId },
              headers: {
                ...DEFAULT_HEADERS,
                Referer: `https://sspai.com/u/${encodeURIComponent(rawId)}/posts`,
              },
            })
            .json();
          if (!userInfo || userInfo.error !== 0 || !userInfo.data || !userInfo.data.id) {
            throw new Error(`未找到少数派作者：${rawId}`);
          }
          authorId = String(userInfo.data.id);
        }

        const fetchFull = shouldFetchFullText(ctx);
        const limit = resolveLimit(ctx, fetchFull);
        const resp = ctx.http
          .get("https://sspai.com/api/v1/articles", {
            query: {
              offset: 0,
              limit,
              author_ids: authorId,
              include_total: "false",
            },
            headers: DEFAULT_HEADERS,
          })
          .json();
        const list = Array.isArray(resp.list) ? resp.list : [];
        const firstAuthor = list[0] && list[0].author ? list[0].author : null;
        const nickname = (firstAuthor && firstAuthor.nickname) || rawId;
        const slug = (firstAuthor && firstAuthor.slug) || rawId;
        return {
          title: `${nickname} · 少数派作者`,
          link: `https://sspai.com/u/${encodeURIComponent(slug)}/posts`,
          description: `${nickname} 的最新文章`,
          item: mapArticles(ctx, list, "released_at"),
        };
      },
    },
    {
      path: "/series",
      name: "最新付费栏目",
      description: "少数派最新上架付费栏目更新提醒（不含付费正文）",
      example: "/sspai/series",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://sspai.com/api/v1/series/tag/all/get", {
            headers: DEFAULT_HEADERS,
          })
          .json();
        const categories = Array.isArray(resp.data) ? resp.data : [];
        const seen = new Set();
        const products = [];
        for (const cat of categories) {
          const children = Array.isArray(cat && cat.children) ? cat.children : [];
          for (const item of children) {
            if (!item || !item.sell_status || seen.has(item.id)) continue;
            seen.add(item.id);
            products.push(item);
          }
        }
        const fetchFull = shouldFetchFullText(ctx);
        const limit = resolveLimit(ctx, fetchFull);
        const item = products.slice(0, limit).map((p) => {
          const price = Number(p.price || 0) / 100;
          let description = "";
          if (fetchFull) {
            try {
              const detail = ctx.http
                .get("https://sspai.com/api/v1/series/info/get", {
                  query: { id: p.id, view: "second" },
                  headers: DEFAULT_HEADERS,
                })
                .json().data;
              if (detail) {
                const banner = resolveCdnImage(detail.banner_web || detail.banner);
                if (banner) {
                  description += `<p><img src="${escapeHtml(banner)}" alt="" /></p>`;
                }
                if (detail.intro) {
                  description += String(detail.intro);
                }
              }
            } catch {
              // fallback to empty description
            }
          }
          return {
            title: `￥${price} · ${p.title}`,
            link: `https://sspai.com/series/${p.id}`,
            guid: `sspai-series-${p.id}`,
            author: (p.author && p.author.nickname) || "",
            description,
          };
        });
        return {
          title: "少数派 · 最新付费栏目",
          link: "https://sspai.com/series",
          description: "少数派最新上架付费栏目更新提醒",
          item,
        };
      },
    },
  ],
});
