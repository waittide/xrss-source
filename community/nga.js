/// <reference path="../types/plugin-sdk.d.ts" />

const X_UA = "NGA_skull/6.0.5(iPhone10,3;iOS 12.0.1)";

function buildNgaHeaders(ctx) {
  const uid = String(ctx.settings.uid || "").trim();
  const cid = String(ctx.settings.cid || "").trim();
  const ts = Math.floor(Date.now() / 1000);
  const cookie =
    uid && cid
      ? `ngaPassportUid=${uid}; ngaPassportCid=${cid};`
      : `guestJs=${ts};`;
  return {
    "X-User-Agent": X_UA,
    "Content-Type": "application/x-www-form-urlencoded",
    Cookie: cookie,
  };
}

function encodeForm(obj) {
  const pairs = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null && v !== "") {
      pairs.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
    }
  }
  return pairs.join("&");
}

function toIso(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return "";
  return new Date(n * 1000).toISOString();
}

function formatNgaBbcode(raw) {
  if (!raw) return "";
  let s = String(raw);
  // NGA uses <br/> directly; convert BBCode tags to clean HTML
  s = s.replace(/\[img\]([^\[]+?)\[\/img\]/gi, (_m, p1) => {
    const clean = String(p1).trim().replace(/\?.*$/, "");
    const src = clean.startsWith(".")
      ? "https://img.nga.178.com/attachments" + clean.slice(1)
      : clean;
    return `<p><img src="${src}" alt="" /></p>`;
  });
  s = s.replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, '<a href="$1">$2</a>');
  s = s.replace(/\[url\]([^\[]+?)\[\/url\]/gi, '<a href="$1">$1</a>');
  s = s.replace(/\[b\]([\s\S]*?)\[\/b\]/gi, "<strong>$1</strong>");
  s = s.replace(/\[i\]([\s\S]*?)\[\/i\]/gi, "<em>$1</em>");
  s = s.replace(/\[u\]([\s\S]*?)\[\/u\]/gi, "<u>$1</u>");
  s = s.replace(/\[del\]([\s\S]*?)\[\/del\]/gi, "<del>$1</del>");
  s = s.replace(/\[h\]([\s\S]*?)\[\/h\]/gi, "<h4>$1</h4>");
  s = s.replace(/\[quote\]([\s\S]*?)\[\/quote\]/gi, "<blockquote>$1</blockquote>");
  s = s.replace(/\[code(?:=[^\]]+)?\]([\s\S]*?)\[\/code\]/gi, "<pre><code>$1</code></pre>");
  s = s.replace(
    /\[collapse(?:=([^\]]*))?\]([\s\S]*?)\[\/collapse\]/gi,
    (_m, label, body) => `<details><summary>${label || "折叠内容"}</summary>${body}</details>`,
  );
  s = s.replace(/\[dice\]([\s\S]*?)\[\/dice\]/gi, "<strong>ROLL: $1</strong>");
  // Strip remaining visual BBCode wrappers while keeping text
  s = s.replace(/\[(?:color|size|font|align|uid|tid|pid|flash|s:[^\]]*)=?[^\]]*\]/gi, "");
  s = s.replace(/\[\/(?:color|size|font|align|uid|tid|pid|flash)\]/gi, "");
  return s;
}

function shouldFetchFull(ctx) {
  if (ctx.query.full === "0" || ctx.query.full === "false") return false;
  if (typeof ctx.settings.fetchFullText === "boolean") return ctx.settings.fetchFullText;
  return String(ctx.settings.fetchFullText || "true") !== "false";
}

export default definePlugin({
  id: "nga",
  name: "NGA 玩家社区",
  version: "1.0.0",
  group: "community",
  baseUrl: "https://bbs.nga.cn",
  description: "NGA 玩家社区版面帖子列表（支持精华筛选与首楼正文）及帖子追更（参考 RSSHub）",
  settings: [
    {
      key: "fetchFullText",
      label: "版面列表抓取主楼正文",
      type: "switch",
      description: "开启后抓取版面帖子的主楼正文与附件图片（最多 10 帖）；关闭后仅返回标题与时间",
      default: true,
    },
    {
      key: "uid",
      label: "ngaPassportUid（可选）",
      type: "text",
      description: "访问需要登录的版面或帖子时填写浏览器 Cookie 中的 ngaPassportUid",
      default: "",
    },
    {
      key: "cid",
      label: "ngaPassportCid（可选）",
      type: "password",
      description: "与 ngaPassportUid 配对使用，填浏览器 Cookie 中的 ngaPassportCid",
      default: "",
    },
  ],
  routes: [
    {
      path: "/forum/:fid/:recommend?",
      name: "版面帖子",
      description: "订阅 NGA 指定版面（fid）的最新帖子或精华帖",
      example: "/nga/forum/489",
      parameters: {
        fid: "版面 ID（URL 中的 fid，如 489、-7、414、706）",
        recommend: "留空为全部帖子，填 1 仅看精华帖",
      },
      async handler(ctx) {
        const fid = String(ctx.params.fid || "").trim();
        const recommend = ctx.params.recommend ? 1 : 0;
        const headers = buildNgaHeaders(ctx);
        const resp = ctx.http
          .post("https://ngabbs.com/app_api.php?__lib=subject&__act=list", {
            headers,
            body: encodeForm({ fid, recommend }),
          })
          .json();
        if (!resp || resp.code !== 0) {
          throw new Error(`NGA 版面加载失败：${(resp && resp.msg) || "未知错误"}`);
        }

        const forumName = resp.forumname || `版面 ${fid}`;
        const rawList = (resp.result && resp.result.data) || [];
        const seen = new Set();
        const threads = [];
        for (const t of Array.isArray(rawList) ? rawList : []) {
          if (!t || !t.tid || seen.has(t.tid)) continue;
          seen.add(t.tid);
          threads.push(t);
        }

        const full = shouldFetchFull(ctx);
        const sliced = threads.slice(0, full ? 10 : 25);
        const item = sliced.map((t) => {
          const link = `https://nga.178.com/read.php?tid=${t.tid}`;
          let description = "";
          if (full) {
            try {
              const postResp = ctx.http
                .post("https://ngabbs.com/app_api.php?__lib=post&__act=list", {
                  headers,
                  body: encodeForm({ tid: t.tid }),
                })
                .json();
              if (postResp && postResp.code === 0 && Array.isArray(postResp.result) && postResp.result[0]) {
                description = formatNgaBbcode(postResp.result[0].content);
              }
            } catch {
              // ignore per-thread error
            }
          }
          return {
            title: String(t.subject || ""),
            link,
            guid: `nga-tid-${t.tid}`,
            author: String(t.author || ""),
            pubDate: toIso(t.postdate),
            description,
          };
        });

        return {
          title: `NGA · ${forumName}${recommend ? "（精华）" : ""}`,
          link: `https://nga.178.com/thread.php?fid=${encodeURIComponent(fid)}`,
          description: `NGA 玩家社区 ${forumName}`,
          item,
        };
      },
    },
    {
      path: "/post/:tid/:authorId?",
      name: "帖子追更",
      description: "订阅 NGA 指定帖子的最新回复（可选仅看指定作者/楼主）",
      example: "/nga/post/18449558",
      parameters: {
        tid: "帖子 ID（URL 中的 tid）",
        authorId: "可选，作者 UID（只看该作者回复）",
      },
      async handler(ctx) {
        const tid = String(ctx.params.tid || "").trim();
        const authorId = String(ctx.params.authorId || "").trim();
        const headers = buildNgaHeaders(ctx);
        const resp = ctx.http
          .post("https://ngabbs.com/app_api.php?__lib=post&__act=list", {
            headers,
            body: encodeForm({ tid, authorid: authorId || undefined }),
          })
          .json();
        if (!resp || resp.code !== 0) {
          throw new Error(`NGA 帖子加载失败：${(resp && resp.msg) || "未知错误"}`);
        }

        const baseLink = `https://nga.178.com/read.php?tid=${encodeURIComponent(tid)}${authorId ? `&authorid=${encodeURIComponent(authorId)}` : ""}`;
        const posts = Array.isArray(resp.result) ? resp.result : [];
        const item = posts.map((p) => {
          const html = formatNgaBbcode(p.content);
          const plain = ctx.html.text(html).trim();
          const title = plain
            ? plain.length > 72
              ? plain.slice(0, 72) + "..."
              : plain
            : `回复 #${p.pid}`;
          const author =
            p.author && Number(p.author.uid) === Number(resp.tauthorid)
              ? String(resp.tauthor || p.author.username || "")
              : String((p.author && p.author.username) || "");
          return {
            title,
            link: `${baseLink}#postcontent${p.pid}`,
            guid: `nga-pid-${tid}-${p.pid}`,
            author,
            pubDate: toIso(p.postdatetimestamp),
            description: html,
          };
        });

        return {
          title: `NGA · ${resp.tsubject || `帖子 ${tid}`}`,
          link: baseLink,
          description: `NGA 帖子 ${resp.tsubject || tid} 最新回复`,
          item,
        };
      },
    },
  ],
});
