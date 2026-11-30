/// <reference path="../types/plugin-sdk.d.ts" />

const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function mapSubjectCollection(items) {
  return (Array.isArray(items) ? items : []).map((it) => {
    const score =
      it.rating && it.rating.value ? `${Number(it.rating.value).toFixed(1)} 分` : it.null_rating_reason || "暂无评分";
    const coverUrl = (it.cover && it.cover.url) || "";
    const img = coverUrl ? `<p><img src="${esc(coverUrl)}" alt="" /></p>` : "";
    const meta = [it.card_subtitle || it.info || "", `评分：${score}`, it.description || ""]
      .filter(Boolean)
      .map((line) => `<p>${esc(line)}</p>`)
      .join("");
    return {
      title: `${it.title || ""}（${score}）`,
      link: String(it.url || ""),
      guid: `douban-${it.id || it.url}`,
      description: img + meta,
    };
  });
}

export default definePlugin({
  id: "douban",
  name: "豆瓣",
  version: "1.0.0",
  group: "community",
  baseUrl: "https://www.douban.com",
  description: "豆瓣正在热映、一周口碑电影榜、热门图书榜与豆瓣小组讨论（参考 RSSHub）",
  routes: [
    {
      path: "/movie/playing",
      name: "正在热映电影",
      description: "豆瓣院线正在热映电影列表",
      example: "/douban/movie/playing",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://m.douban.com/rexxar/api/v2/subject_collection/movie_showing/items", {
            query: { start: 0, count: 25 },
            headers: { "User-Agent": UA, Referer: "https://m.douban.com/movie/" },
          })
          .json();
        return {
          title: "豆瓣 · 正在热映电影",
          link: "https://movie.douban.com/cinema/nowplaying/",
          description: "豆瓣院线正在热映电影",
          item: mapSubjectCollection(resp && resp.subject_collection_items),
        };
      },
    },
    {
      path: "/movie/weekly",
      name: "一周口碑电影榜",
      description: "豆瓣每周口碑电影榜单",
      example: "/douban/movie/weekly",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://m.douban.com/rexxar/api/v2/subject_collection/movie_weekly_best/items", {
            query: { start: 0, count: 20 },
            headers: { "User-Agent": UA, Referer: "https://m.douban.com/movie/" },
          })
          .json();
        return {
          title: "豆瓣 · 一周口碑电影榜",
          link: "https://movie.douban.com/chart",
          description: "豆瓣每周更新的一周口碑电影榜",
          item: mapSubjectCollection(resp && resp.subject_collection_items),
        };
      },
    },
    {
      path: "/book/rank/:type?",
      name: "热门图书排行",
      description: "豆瓣虚构类与非虚构类热门图书榜",
      example: "/douban/book/rank/fiction",
      parameters: {
        type: "fiction（虚构类）、nonfiction（非虚构类）、不填则合并两榜",
      },
      async handler(ctx) {
        const type = String(ctx.params.type || "").trim();
        const headers = { "User-Agent": UA, Referer: "https://m.douban.com/book/" };
        let items = [];
        if (type === "fiction" || type === "nonfiction") {
          const r = ctx.http
            .get(`https://m.douban.com/rexxar/api/v2/subject_collection/book_${type}/items`, {
              query: { start: 0, count: 20 },
              headers,
            })
            .json();
          items = r.subject_collection_items || [];
        } else {
          const r1 = ctx.http
            .get("https://m.douban.com/rexxar/api/v2/subject_collection/book_fiction/items", {
              query: { start: 0, count: 10 },
              headers,
            })
            .json();
          const r2 = ctx.http
            .get("https://m.douban.com/rexxar/api/v2/subject_collection/book_nonfiction/items", {
              query: { start: 0, count: 10 },
              headers,
            })
            .json();
          items = [...(r1.subject_collection_items || []), ...(r2.subject_collection_items || [])];
        }
        const label = type === "fiction" ? "虚构类" : type === "nonfiction" ? "非虚构类" : "全部";
        return {
          title: `豆瓣热门图书 · ${label}`,
          link: "https://book.douban.com/chart",
          description: `豆瓣热门图书排行榜（${label}）`,
          item: mapSubjectCollection(items),
        };
      },
    },
    {
      path: "/group/:id",
      name: "豆瓣小组",
      description: "订阅指定豆瓣小组的最新讨论帖",
      example: "/douban/group/648102",
      parameters: {
        id: "豆瓣小组 ID（douban.com/group/<id>/）",
      },
      async handler(ctx) {
        const id = String(ctx.params.id || "").trim();
        const resp = ctx.http
          .get(`https://m.douban.com/rexxar/api/v2/group/${encodeURIComponent(id)}/topics`, {
            query: { count: 25 },
            headers: {
              "User-Agent": UA,
              Referer: `https://m.douban.com/group/${encodeURIComponent(id)}/`,
            },
          })
          .json();
        const topics = Array.isArray(resp && resp.topics) ? resp.topics : [];
        const item = topics.map((t) => ({
          title: String(t.title || ""),
          link: String(t.url || `https://www.douban.com/group/topic/${t.id}/`),
          guid: `douban-topic-${t.id}`,
          author: (t.author && t.author.name) || "",
          pubDate: t.create_time ? String(t.create_time).replace(" ", "T") + "+08:00" : "",
          description: t.abstract ? `<p>${esc(t.abstract)}</p>` : "",
        }));
        return {
          title: `豆瓣小组 · ${id}`,
          link: `https://www.douban.com/group/${encodeURIComponent(id)}/`,
          description: `豆瓣小组 ${id} 最新讨论`,
          item,
        };
      },
    },
  ],
});
