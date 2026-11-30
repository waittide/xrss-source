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

function extractBgUrls(html) {
  const urls = [];
  const re = /background-image\s*:\s*url\((['"]?)(https?:\/\/[^)'"\s]+)\1\)/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (m[2] && !urls.includes(m[2])) {
      urls.push(m[2]);
    }
  }
  return urls;
}

export default definePlugin({
  id: "telegram",
  name: "Telegram",
  version: "1.0.0",
  group: "community",
  baseUrl: "https://t.me",
  description: "免登录订阅 Telegram 公开频道消息（基于 t.me/s/ 预览页，参考 RSSHub）",
  routes: [
    {
      path: "/channel/:username",
      name: "公开频道",
      description: "订阅任意 Telegram 公开频道的最新动态与图片",
      example: "/telegram/channel/telegram",
      parameters: {
        username: "频道用户名（不含 @，例如 telegram、awesomeRSSHub）",
      },
      async handler(ctx) {
        const username = String(ctx.params.username || "").replace(/^@+/, "").trim();
        if (!username) {
          throw new Error("请提供 Telegram 频道用户名");
        }
        const url = `https://t.me/s/${encodeURIComponent(username)}`;
        const html = ctx.http.get(url, { headers: { "User-Agent": UA } }).text();
        const channelTitle =
          ctx.html.text(html, ".tgme_channel_info_header_title") || `@${username}`;
        const channelDesc = ctx.html.text(html, ".tgme_channel_info_description");
        const nodes = ctx.html.select(html, ".tgme_widget_message_wrap");

        const item = nodes
          .slice()
          .reverse()
          .map((wrap) => {
            const link = ctx.html.attr(wrap, "a.tgme_widget_message_date", "href");
            const pubDate = ctx.html.attr(wrap, "a.tgme_widget_message_date time", "datetime");
            const author =
              ctx.html.text(wrap, ".tgme_widget_message_from_author") || channelTitle;
            const msgHtml = ctx.html.html(wrap, ".tgme_widget_message_text");
            const plainText = ctx.html.text(wrap, ".tgme_widget_message_text");
            const photos = extractBgUrls(wrap);
            const photoHtml = photos
              .map((src) => `<p><img src="${esc(src)}" alt="" /></p>`)
              .join("");

            if (!msgHtml && !photoHtml) return null;
            const firstLine = (plainText.split(/\r?\n/)[0] || "").trim();
            const title = firstLine
              ? firstLine.length > 80
                ? firstLine.slice(0, 80) + "..."
                : firstLine
              : photos.length > 0
                ? `[${photos.length} 张图片]`
                : channelTitle;

            return {
              title,
              link: link || url,
              guid: link || `tg-${username}-${pubDate}-${title.slice(0, 24)}`,
              author,
              pubDate,
              description: (msgHtml ? `<div>${msgHtml}</div>` : "") + photoHtml,
            };
          })
          .filter(Boolean);

        return {
          title: `${channelTitle} · Telegram`,
          link: url,
          description: channelDesc || `Telegram channel @${username}`,
          item,
        };
      },
    },
  ],
});
