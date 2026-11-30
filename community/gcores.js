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

function resolveGcoresImage(path) {
  if (!path) return "";
  const raw = String(path).trim();
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  return "https://image.gcores.com/" + raw.replace(/^\/+/, "");
}

function renderDraftContent(rawContent, coverUrl, excerpt) {
  let html = "";
  if (coverUrl) {
    html += `<p><img src="${esc(coverUrl)}" alt="" /></p>`;
  }
  if (rawContent) {
    try {
      const parsed = JSON.parse(rawContent);
      const blocks = Array.isArray(parsed && parsed.blocks) ? parsed.blocks : [];
      const entityMap = (parsed && parsed.entityMap) || {};
      const parts = [];
      for (const b of blocks) {
        if (!b) continue;
        if (b.type === "atomic" && Array.isArray(b.entityRanges) && b.entityRanges.length) {
          for (const er of b.entityRanges) {
            const ent = entityMap[String(er.key)];
            if (ent && ent.type === "IMAGE" && ent.data && ent.data.path) {
              const src = resolveGcoresImage(ent.data.path);
              const cap = ent.data.caption ? `<figcaption>${esc(ent.data.caption)}</figcaption>` : "";
              parts.push(`<figure><img src="${esc(src)}" alt="" />${cap}</figure>`);
            }
          }
          continue;
        }
        const text = String(b.text || "").trim();
        if (!text) continue;
        if (b.type === "header-two" || b.type === "header-three") {
          parts.push(`<h3>${esc(text)}</h3>`);
        } else if (b.type === "blockquote") {
          parts.push(`<blockquote>${esc(text)}</blockquote>`);
        } else {
          parts.push(`<p>${esc(text)}</p>`);
        }
      }
      if (parts.length) {
        return html + parts.join("");
      }
    } catch {
      // fall through
    }
  }
  if (excerpt) {
    html += `<p>${esc(excerpt)}</p>`;
  }
  return html;
}

function mapGcoresResponse(resp, typePath) {
  const data = Array.isArray(resp && resp.data) ? resp.data : [];
  const included = Array.isArray(resp && resp.included) ? resp.included : [];
  const users = new Map();
  const cats = new Map();
  for (const inc of included) {
    if (!inc || !inc.id) continue;
    if (inc.type === "users") users.set(inc.id, (inc.attributes && inc.attributes.nickname) || "");
    if (inc.type === "categories") cats.set(inc.id, (inc.attributes && inc.attributes.name) || "");
  }
  return data.map((row) => {
    const a = row.attributes || {};
    const rel = row.relationships || {};
    const uid = rel.user && rel.user.data && rel.user.data.id;
    const cid = rel.category && rel.category.data && rel.category.data.id;
    const cover = resolveGcoresImage(a.cover || a.thumb);
    return {
      title: String(a.title || ""),
      link: `https://www.gcores.com/${typePath}/${row.id}`,
      guid: `gcores-${row.type || typePath}-${row.id}`,
      author: (uid && users.get(uid)) || "机核",
      pubDate: String(a["published-at"] || ""),
      category: cid && cats.get(cid) ? [cats.get(cid)] : [],
      description: renderDraftContent(a.content, cover, a.excerpt || a.desc),
    };
  });
}

export default definePlugin({
  id: "gcores",
  name: "机核 GCORES",
  version: "1.0.0",
  group: "community",
  baseUrl: "https://www.gcores.com",
  description: "机核网游戏资讯、深度文章与播客节目（含图文正文，参考 RSSHub）",
  routes: [
    {
      path: "/news",
      name: "游戏资讯",
      description: "机核网最新游戏与 ACG 资讯",
      example: "/gcores/news",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://www.gcores.com/gapi/v1/articles", {
            query: {
              "page[limit]": 20,
              sort: "-published-at",
              include: "category,user",
              "filter[list-all]": 1,
              "filter[is-news]": 1,
            },
            headers: { "User-Agent": UA },
          })
          .json();
        return {
          title: "机核 · 资讯",
          link: "https://www.gcores.com/news",
          description: "机核网最新游戏资讯",
          item: mapGcoresResponse(resp, "articles"),
        };
      },
    },
    {
      path: "/articles",
      name: "深度文章",
      description: "机核网深度专题与评测文章",
      example: "/gcores/articles",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://www.gcores.com/gapi/v1/articles", {
            query: {
              "page[limit]": 20,
              sort: "-published-at",
              include: "category,user",
              "filter[list-all]": 1,
              "filter[is-news]": 0,
            },
            headers: { "User-Agent": UA },
          })
          .json();
        return {
          title: "机核 · 文章",
          link: "https://www.gcores.com/articles",
          description: "机核网深度文章",
          item: mapGcoresResponse(resp, "articles"),
        };
      },
    },
    {
      path: "/radios",
      name: "机核播客",
      description: "机核电台最新播客节目",
      example: "/gcores/radios",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://www.gcores.com/gapi/v1/radios", {
            query: {
              "page[limit]": 20,
              sort: "-published-at",
              include: "category,user",
              "filter[list-all]": 1,
            },
            headers: { "User-Agent": UA },
          })
          .json();
        return {
          title: "机核 · 播客",
          link: "https://www.gcores.com/radios",
          description: "机核电台播客节目",
          item: mapGcoresResponse(resp, "radios"),
        };
      },
    },
  ],
});
