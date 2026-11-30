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

export default definePlugin({
  id: "huggingface",
  name: "Hugging Face",
  version: "1.0.0",
  group: "programming",
  baseUrl: "https://huggingface.co",
  description: "Hugging Face Daily Papers 与官方技术博客（参考 RSSHub）",
  routes: [
    {
      path: "/daily-papers/:minVotes?",
      name: "Daily Papers",
      description: "Hugging Face 每日精选 AI 论文（可按最低赞数过滤）",
      example: "/huggingface/daily-papers/10",
      parameters: {
        minVotes: "最低点赞数过滤（可选，默认 0）",
      },
      async handler(ctx) {
        const minVotes = Number.parseInt(String(ctx.params.minVotes || "0"), 10) || 0;
        const list = ctx.http
          .get("https://huggingface.co/api/daily_papers", {
            query: { limit: 30 },
            headers: { "User-Agent": UA },
          })
          .json();
        const item = (Array.isArray(list) ? list : [])
          .filter((row) => {
            const votes = Number(row && row.paper && row.paper.upvotes) || 0;
            return votes >= minVotes;
          })
          .map((row) => {
            const p = row.paper || {};
            const authors = Array.isArray(p.authors)
              ? p.authors.map((a) => a && a.name).filter(Boolean).join(", ")
              : "";
            const thumb = row.thumbnail
              ? `<p><img src="${esc(row.thumbnail)}" alt="" /></p>`
              : "";
            const votes = Number(p.upvotes || 0);
            const summary = p.summary ? `<p>${esc(p.summary)}</p>` : "";
            const links = p.id
              ? `<p><a href="https://arxiv.org/abs/${encodeURIComponent(p.id)}">arXiv</a> · Upvotes: ${votes}</p>`
              : "";
            return {
              title: String(row.title || p.title || ""),
              link: `https://huggingface.co/papers/${p.id}`,
              guid: `hf-paper-${p.id}`,
              author: authors,
              pubDate: String(row.publishedAt || p.publishedAt || ""),
              description: thumb + summary + links,
            };
          });
        return {
          title: "Hugging Face · Daily Papers",
          link: "https://huggingface.co/papers",
          description: "Hugging Face Daily Papers",
          item,
        };
      },
    },
    {
      path: "/blog",
      name: "官方博客",
      description: "Hugging Face 官方工程与研究博客",
      example: "/huggingface/blog",
      async handler(ctx) {
        const resp = ctx.http
          .get("https://huggingface.co/api/blog", { headers: { "User-Agent": UA } })
          .json();
        const blogs = Array.isArray(resp && resp.allBlogs) ? resp.allBlogs : [];
        const item = blogs.slice(0, 25).map((b) => {
          const link = ctx.html.resolveUrl("https://huggingface.co/", b.url || "");
          const thumb = b.thumbnail
            ? `<p><img src="${esc(ctx.html.resolveUrl("https://huggingface.co/", b.thumbnail))}" alt="" /></p>`
            : "";
          const authors = Array.isArray(b.authorsData)
            ? b.authorsData.map((a) => (a && (a.fullname || a.name)) || "").filter(Boolean).join(", ")
            : "";
          return {
            title: String(b.title || ""),
            link,
            guid: `hf-blog-${b.slug || link}`,
            author: authors,
            pubDate: String(b.publishedAt || ""),
            category: Array.isArray(b.tags) ? b.tags : [],
            description: thumb,
          };
        });
        return {
          title: "Hugging Face · Blog",
          link: "https://huggingface.co/blog",
          description: "Hugging Face Official Blog",
          item,
        };
      },
    },
  ],
});
