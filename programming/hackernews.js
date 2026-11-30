/// <reference path="../types/plugin-sdk.d.ts" />

export default definePlugin({
  id: "hackernews",
  name: "Hacker News",
  version: "1.0.0",
  group: "programming",
  baseUrl: "https://news.ycombinator.com",
  description: "Hacker News 热门 / 最新 / 精华 / Show / Ask 榜单",
  routes: [
    {
      path: "/stories/:category?",
      name: "HN 榜单",
      description: "通过官方 Firebase API 聚合 Hacker News 帖子",
      example: "/hackernews/stories/top",
      parameters: {
        category: "top / new / best / ask / show（默认 top）",
      },
      async handler(ctx) {
        const cat = ctx.params.category || "top";
        const valid = ["top", "new", "best", "ask", "show"];
        const kind = valid.includes(cat) ? cat : "top";
        const ids = ctx.http
          .get("https://hacker-news.firebaseio.com/v0/" + kind + "stories.json")
          .json();
        const limit = Math.min(Number(ctx.query.limit || 12), 15);
        const topIds = (Array.isArray(ids) ? ids : []).slice(0, limit);
        const item = [];
        for (const id of topIds) {
          const story = ctx.http
            .get("https://hacker-news.firebaseio.com/v0/item/" + id + ".json")
            .json();
          if (!story || !story.title) continue;
          const hnUrl = "https://news.ycombinator.com/item?id=" + story.id;
          item.push({
            title: story.title,
            link: story.url || hnUrl,
            guid: String(story.id),
            author: story.by || "",
            pubDate: story.time ? new Date(story.time * 1000).toISOString() : "",
            commentsUrl: hnUrl,
            description:
              (story.text ? story.text : "") +
              '<p>Score: ' +
              (story.score || 0) +
              ' · <a href="' +
              hnUrl +
              '">Comments (' +
              (story.descendants || 0) +
              ")</a></p>",
            category: ["HackerNews", kind],
          });
        }
        return {
          title: "Hacker News · " + kind.toUpperCase(),
          link: "https://news.ycombinator.com/",
          description: "Hacker News " + kind + " stories",
          item,
        };
      },
    },
  ],
});
