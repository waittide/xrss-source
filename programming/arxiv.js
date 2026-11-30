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

function decodeXml(s) {
  return String(s || "")
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function tagText(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\/${tag}>`, "i"));
  return m ? decodeXml(m[1].trim()).replace(/\s+/g, " ").trim() : "";
}

function parseArxivRss(xml, limit) {
  const blocks = (xml.match(/<item>[\s\S]*?<\/item>/gi) || []).slice(0, limit);
  return blocks.map((block) => {
    const title = tagText(block, "title");
    const link = tagText(block, "link");
    const guid = tagText(block, "guid") || link;
    const pubDate = tagText(block, "pubDate");
    const author = tagText(block, "dc:creator");
    const desc = tagText(block, "description");
    const catMatches = block.match(/<category>([\s\S]*?)<\/category>/gi) || [];
    const category = catMatches
      .map((c) => decodeXml(c.replace(/<\/?category>/gi, "").trim()))
      .filter(Boolean);
    return {
      title,
      link,
      guid,
      author,
      pubDate,
      category,
      description: desc ? `<p>${esc(desc)}</p>` : "",
    };
  });
}

function parseArxivAtom(xml) {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];
  return entries.map((entry) => {
    const id = tagText(entry, "id");
    const title = tagText(entry, "title");
    const summary = tagText(entry, "summary");
    const published = tagText(entry, "published") || tagText(entry, "updated");
    const authorMatches = entry.match(/<name>([\s\S]*?)<\/name>/gi) || [];
    const authors = authorMatches
      .map((a) => decodeXml(a.replace(/<\/?name>/gi, "")).trim())
      .filter(Boolean)
      .join(", ");
    const catMatches = entry.match(/<category[^>]+term="([^"]+)"/gi) || [];
    const categories = catMatches
      .map((c) => {
        const m = c.match(/term="([^"]+)"/i);
        return m ? m[1] : "";
      })
      .filter(Boolean);
    const pdfMatch = entry.match(/<link[^>]+title="pdf"[^>]+href="([^"]+)"/i);
    const pdfLink = pdfMatch ? pdfMatch[1] : "";
    const desc =
      `<p>${esc(summary)}</p>` +
      (pdfLink ? `<p><a href="${esc(pdfLink)}">下载 PDF</a></p>` : "");
    return {
      title,
      link: id,
      guid: id,
      author: authors,
      pubDate: published,
      category: categories,
      description: desc,
    };
  });
}

export default definePlugin({
  id: "arxiv",
  name: "arXiv",
  version: "1.0.0",
  group: "programming",
  baseUrl: "https://arxiv.org",
  description: "arXiv 学术论文按学科分类或检索词订阅（参考 RSSHub）",
  routes: [
    {
      path: "/category/:cat?",
      name: "学科分类论文",
      description: "按 arXiv 学科分类订阅最新论文",
      example: "/arxiv/category/cs.AI",
      parameters: {
        cat: "学科代码，如 cs.AI（默认）、cs.CL、cs.CV、cs.LG、cs.SE",
      },
      async handler(ctx) {
        const cat = String(ctx.params.cat || "cs.AI").trim();
        const limit = Math.min(40, Number.parseInt(String(ctx.query.limit || "20"), 10) || 20);
        const xml = ctx.http
          .get(`https://rss.arxiv.org/rss/${encodeURIComponent(cat)}`, {
            headers: { "User-Agent": UA },
          })
          .text();
        return {
          title: `arXiv · ${cat}`,
          link: `https://arxiv.org/list/${encodeURIComponent(cat)}/recent`,
          description: `arXiv ${cat} 最新论文`,
          item: parseArxivRss(xml, limit),
        };
      },
    },
    {
      path: "/search/:keyword",
      name: "关键词检索",
      description: "按关键词订阅 arXiv 最新论文",
      example: "/arxiv/search/LLM",
      parameters: {
        keyword: "英文检索关键词，如 LLM、Diffusion、Rust",
      },
      async handler(ctx) {
        const keyword = decodeURIComponent(ctx.params.keyword || "").trim();
        const limit = Math.min(30, Number.parseInt(String(ctx.query.limit || "15"), 10) || 15);
        const xml = ctx.http
          .get("https://export.arxiv.org/api/query", {
            query: {
              search_query: `all:${keyword}`,
              start: 0,
              max_results: limit,
              sortBy: "submittedDate",
              sortOrder: "descending",
            },
            headers: { "User-Agent": UA },
          })
          .text();
        return {
          title: `arXiv 搜索 · ${keyword}`,
          link: `https://arxiv.org/search/?query=${encodeURIComponent(keyword)}&searchtype=all`,
          description: `arXiv 关键词「${keyword}」最新论文`,
          item: parseArxivAtom(xml),
        };
      },
    },
  ],
});
