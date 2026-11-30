/// <reference path="../types/plugin-sdk.d.ts" />

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const SECTIONS = {
  hotNews: "澎湃热榜",
  financialInformationNews: "澎湃快讯",
  morningEveningNews: "早晚报",
  editorHandpicked: "要闻精选",
};

const CHANNELS = {
  "25950": "时事",
  "25951": "财经",
  "119908": "科技",
  "25952": "思想",
  "119489": "智库",
  "25953": "生活",
  "122908": "国际",
  "36079": "澎湃号",
  "-21": "体育",
  "-24": "评论",
};

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toIso(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return "";
  return new Date(n > 1e12 ? n : n * 1000).toISOString();
}

function mapPaperItems(list) {
  return (Array.isArray(list) ? list : [])
    .filter((it) => it && it.contId)
    .slice(0, 25)
    .map((it) => {
      const link = `https://www.thepaper.cn/newsDetail_forward_${it.contId}`;
      const img = it.pic ? `<p><img src="${esc(it.pic)}" alt="" /></p>` : "";
      const summary = it.summary || it.name || "";
      const nodeName = (it.nodeInfo && it.nodeInfo.name) || "";
      return {
        title: String(it.name || ""),
        link,
        guid: `thepaper-${it.contId}`,
        author: String(it.author || nodeName || "澎湃新闻"),
        pubDate: toIso(it.pubTimeLong || it.pubTimeNew),
        category: nodeName ? [nodeName] : [],
        description: img + (summary ? `<p>${esc(summary)}</p>` : ""),
      };
    });
}

export default definePlugin({
  id: "thepaper",
  name: "澎湃新闻",
  version: "1.0.0",
  group: "news",
  baseUrl: "https://www.thepaper.cn",
  description: "澎湃新闻热榜、快讯、早晚报、要闻精选与各频道新闻（参考 RSSHub）",
  routes: [
    {
      path: "/sidebar/:sec?",
      name: "热榜与精选",
      description: "澎湃热榜、快讯、早晚报或要闻精选",
      example: "/thepaper/sidebar/hotNews",
      parameters: {
        sec: "hotNews（热榜，默认）、financialInformationNews（快讯）、morningEveningNews（早晚报）、editorHandpicked（要闻精选）",
      },
      async handler(ctx) {
        const sec = String(ctx.params.sec || "hotNews");
        const resp = ctx.http
          .get("https://cache.thepaper.cn/contentapi/wwwIndex/rightSidebar", {
            headers: { "User-Agent": UA },
          })
          .json();
        const list = (resp && resp.data && resp.data[sec]) || [];
        return {
          title: `澎湃新闻 · ${SECTIONS[sec] || sec}`,
          link: "https://www.thepaper.cn/",
          description: `澎湃新闻 ${SECTIONS[sec] || sec}`,
          item: mapPaperItems(list),
        };
      },
    },
    {
      path: "/channel/:id?",
      name: "频道新闻",
      description: "澎湃新闻指定频道最新报道",
      example: "/thepaper/channel/25950",
      parameters: {
        id: "25950（时事，默认）、25951（财经）、119908（科技）、122908（国际）、25952（思想）、25953（生活）",
      },
      async handler(ctx) {
        const id = String(ctx.params.id || "25950");
        const resp = ctx.http
          .post("https://api.thepaper.cn/contentapi/nodeCont/getByChannelId", {
            headers: {
              "User-Agent": UA,
              "Content-Type": "application/json",
            },
            body: { channelId: id },
          })
          .json();
        const list = (resp && resp.data && resp.data.list) || [];
        const name = CHANNELS[id] || `频道 ${id}`;
        return {
          title: `澎湃新闻 · ${name}`,
          link: `https://www.thepaper.cn/channel_${encodeURIComponent(id)}`,
          description: `澎湃新闻 ${name}`,
          item: mapPaperItems(list),
        };
      },
    },
  ],
});
