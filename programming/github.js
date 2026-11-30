/// <reference path="../types/plugin-sdk.d.ts" />

export default definePlugin({
  id: "github",
  name: "GitHub",
  version: "1.0.0",
  group: "programming",
  baseUrl: "https://github.com",
  description: "GitHub 仓库列表、Release 发布动态与 Trending 趋势榜单路由",
  settings: [
    {
      key: "token",
      label: "GitHub Personal Access Token（可选）",
      type: "password",
      description: "配置后可显著提升 GitHub API 速率限制",
      default: "",
    },
  ],
  routes: [
    {
      path: "/repos/:user/:type?/:sort?",
      name: "用户仓库列表",
      description: "获取指定 GitHub 用户的公开仓库更新",
      example: "/github/repos/waittide",
      parameters: {
        user: "GitHub 用户名",
        type: "仓库类型: all / owner / member（默认 owner）",
        sort: "排序方式: created / updated / pushed / full_name（默认 updated）",
      },
      async handler(ctx) {
        const user = ctx.params.user;
        const type = ctx.params.type || "owner";
        const sort = ctx.params.sort || "updated";
        const headers = { Accept: "application/vnd.github+json" };
        if (ctx.settings.token) {
          headers.Authorization = "Bearer " + ctx.settings.token;
        }
        const repos = ctx.http
          .get("https://api.github.com/users/" + encodeURIComponent(user) + "/repos", {
            query: { type, sort, per_page: 30 },
            headers,
          })
          .json();
        const item = (Array.isArray(repos) ? repos : []).map((repo) => ({
          title: repo.full_name || repo.name,
          link: repo.html_url,
          guid: String(repo.id),
          author: (repo.owner && repo.owner.login) || user,
          pubDate: repo.pushed_at || repo.updated_at || repo.created_at || "",
          description:
            "<p>" +
            (repo.description || "No description") +
            "</p><p>Language: " +
            (repo.language || "N/A") +
            " · Stars: " +
            (repo.stargazers_count || 0) +
            " · Forks: " +
            (repo.forks_count || 0) +
            "</p>",
          category: repo.language ? [repo.language] : [],
        }));
        return {
          title: user + "'s GitHub Repositories",
          link: "https://github.com/" + user,
          description: "GitHub repositories for " + user,
          item,
        };
      },
    },
    {
      path: "/releases/:owner/:repo",
      name: "仓库 Releases",
      description: "订阅指定 GitHub 仓库的正式/预发布版本说明",
      example: "/github/releases/waittide/xrss",
      parameters: {
        owner: "仓库拥有者",
        repo: "仓库名称",
      },
      async handler(ctx) {
        const owner = ctx.params.owner;
        const repo = ctx.params.repo;
        const headers = { Accept: "application/vnd.github+json" };
        if (ctx.settings.token) {
          headers.Authorization = "Bearer " + ctx.settings.token;
        }
        const releases = ctx.http
          .get(
            "https://api.github.com/repos/" +
              encodeURIComponent(owner) +
              "/" +
              encodeURIComponent(repo) +
              "/releases",
            { query: { per_page: 20 }, headers }
          )
          .json();
        const item = (Array.isArray(releases) ? releases : []).map((rel) => ({
          title: rel.name || rel.tag_name,
          link: rel.html_url,
          guid: String(rel.id),
          author: (rel.author && rel.author.login) || owner,
          pubDate: rel.published_at || rel.created_at || "",
          description: "<pre>" + String(rel.body || "").replace(/</g, "&lt;") + "</pre>",
          category: rel.prerelease ? ["prerelease"] : ["release"],
        }));
        return {
          title: owner + "/" + repo + " Releases",
          link: "https://github.com/" + owner + "/" + repo + "/releases",
          description: "GitHub Releases for " + owner + "/" + repo,
          item,
        };
      },
    },
    {
      path: "/trending/:language?/:since?",
      name: "GitHub Trending",
      description: "解析 GitHub Trending 网页榜单（无官方 RSS）",
      example: "/github/trending/rust/daily",
      parameters: {
        language: "编程语言，如 rust / typescript / all（默认 all）",
        since: "周期: daily / weekly / monthly（默认 daily）",
      },
      async handler(ctx) {
        const lang = ctx.params.language && ctx.params.language !== "all" ? ctx.params.language : "";
        const since = ctx.params.since || "daily";
        const url =
          "https://github.com/trending" +
          (lang ? "/" + encodeURIComponent(lang) : "") +
          "?since=" +
          encodeURIComponent(since);
        const html = ctx.http.get(url).text();
        const rows = ctx.html.select(html, "article.Box-row");
        const item = rows.map((row) => {
          const href = ctx.html.attr(row, "h2 a", "href");
          const fullName = ctx.html.text(row, "h2 a").replace(/s+/g, "");
          const desc = ctx.html.text(row, "p");
          const progLang = ctx.html.text(row, "[itemprop='programmingLanguage']");
          return {
            title: fullName || href,
            link: ctx.html.resolveUrl("https://github.com", href),
            guid: fullName + ":" + since,
            description:
              "<p>" +
              (desc || "Trending repository on GitHub") +
              "</p>" +
              (progLang ? "<p>Language: " + progLang + "</p>" : ""),
            category: progLang ? [progLang] : [],
          };
        });
        return {
          title: "GitHub Trending (" + (lang || "All") + " · " + since + ")",
          link: url,
          description: "GitHub Trending repositories",
          item,
        };
      },
    },
  ],
});
