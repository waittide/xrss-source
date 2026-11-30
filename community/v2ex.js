/// <reference path="../types/plugin-sdk.d.ts" />

export default definePlugin({
  id: "v2ex",
  name: "V2EX",
  version: "1.0.0",
  group: "community",
  baseUrl: "https://www.v2ex.com",
  description: "V2EX 热门主题、最新主题与指定节点主题路由",
  routes: [
    {
      path: "/topics/:type?",
      name: "热门 / 最新主题",
      description: "获取 V2EX 全站最热或最新发布的主题",
      example: "/v2ex/topics/hot",
      parameters: {
        type: "hot / latest（默认 hot）",
      },
      async handler(ctx) {
        const type = ctx.params.type === "latest" ? "latest" : "hot";
        const list = ctx.http
          .get("https://www.v2ex.com/api/topics/" + type + ".json")
          .json();
        const item = (Array.isArray(list) ? list : []).map((t) => ({
          title: t.title,
          link: t.url || "https://www.v2ex.com/t/" + t.id,
          guid: "v2ex-" + t.id,
          author: (t.member && t.member.username) || "",
          pubDate: t.created ? new Date(t.created * 1000).toISOString() : "",
          description: t.content_rendered || t.content || "",
          category: t.node && t.node.title ? [t.node.title] : [],
        }));
        return {
          title: "V2EX · " + (type === "hot" ? "最热主题" : "最新主题"),
          link: "https://www.v2ex.com/",
          description: "V2EX " + type + " topics",
          item,
        };
      },
    },
    {
      path: "/node/:name",
      name: "指定节点主题",
      description: "订阅 V2EX 某个节点下的最新主题",
      example: "/v2ex/node/rust",
      parameters: {
        name: "节点英文标识，例如 rust / programmer / apple",
      },
      async handler(ctx) {
        const name = ctx.params.name;
        const list = ctx.http
          .get("https://www.v2ex.com/api/topics/show.json", {
            query: { node_name: name },
          })
          .json();
        const item = (Array.isArray(list) ? list : []).map((t) => ({
          title: t.title,
          link: t.url || "https://www.v2ex.com/t/" + t.id,
          guid: "v2ex-" + t.id,
          author: (t.member && t.member.username) || "",
          pubDate: t.created ? new Date(t.created * 1000).toISOString() : "",
          description: t.content_rendered || t.content || "",
          category: [name],
        }));
        return {
          title: "V2EX 节点 · " + name,
          link: "https://www.v2ex.com/go/" + encodeURIComponent(name),
          description: "V2EX node " + name,
          item,
        };
      },
    },
  ],
});
