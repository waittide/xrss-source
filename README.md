# xrss-source

[XRSS](https://github.com/waittide/xrss) 的官方外部插件路由聚合仓库（类 RSSHub 的独立 **ES2023 JavaScript 模块插件**）：按领域分目录维护，每个 `.js` 文件对应一个站点解析插件（`export default definePlugin({ ... })`），可将不支持 RSS 的网站映射为标准 RSS 2.0 / Atom / JSON Feed 路由。

支持通过仓库根目录 [`index.min.json`](./index.min.json) 在 XRSS「插件 → 插件市场」中订阅、校验 SHA-256 并一键安装或更新，亦支持手动导入单个 `.js` 文件。

完整 SDK 类型声明见 [`types/plugin-sdk.d.ts`](./types/plugin-sdk.d.ts)。

## 仓库订阅地址

在 XRSS 管理端进入「插件 → 插件市场」，默认已内置以下订阅索引地址：

```text
https://raw.githubusercontent.com/waittide/xrss-source/main/index.min.json
```

## 插件清单（共 22 个）

### 编程与 AI（`programming/`）

| 文件 | 插件 | 路由 | 说明 |
| --- | --- | --- | --- |
| `programming/github.js` | GitHub | `/repos/:user/:type?/:sort?`<br>`/releases/:owner/:repo`<br>`/trending/:language?/:since?` | GitHub 仓库列表、Release 说明与 Trending 榜单 |
| `programming/hackernews.js` | Hacker News | `/stories/:category?` | Hacker News Top / New / Best / Show / Ask 榜单 |
| `programming/juejin.js` | 稀土掘金 | `/category/:category?`<br>`/tag/:tag`<br>`/posts/:id` | 掘金分类推荐、标签文章与作者专栏 |
| `programming/huggingface.js` | Hugging Face | `/daily-papers/:minVotes?`<br>`/blog` | Hugging Face Daily Papers 与官方技术博客 |
| `programming/arxiv.js` | arXiv | `/category/:cat?`<br>`/search/:keyword` | arXiv 学科分类与关键词论文订阅 |
| `programming/infoq.js` | InfoQ 中文站 | `/recommend`<br>`/topic/:id` | InfoQ 首页推荐与指定话题文章 |
| `programming/baoyu.js` | 宝玉的分享 | `/feed`<br>`/blog`<br>`/translations` | 宝玉的分享全文订阅（补全官方 feed.xml 完整正文与题图） |

### 资讯媒体（`news/`）

| 文件 | 插件 | 路由 | 说明 |
| --- | --- | --- | --- |
| `news/sspai.js` | 少数派 | `/index` `/matrix` `/tag/:keyword`<br>`/column/:id` `/topic/:id` `/topics`<br>`/author/:id` `/series` | 少数派首页、Matrix、标签、专栏、专题、作者与付费栏目 |
| `news/36kr.js` | 36氪 | `/hot-list/:type?` | 36氪人气热榜、综合收藏榜与热议榜 |
| `news/ithome.js` | IT之家 | `/ranking/:type?`<br>`/category/:caty?` | IT之家日榜/周榜/月榜与科技分类资讯 |
| `news/thepaper.js` | 澎湃新闻 | `/sidebar/:sec?`<br>`/channel/:id?` | 澎湃热榜、快讯、早晚报、要闻精选与频道报道 |
| `news/cls.js` | 财联社 | `/hot`<br>`/depth/:category?` | 财联社热门文章排行榜与财经深度频道 |

### 社区与泛娱乐（`community/`）

| 文件 | 插件 | 路由 | 说明 |
| --- | --- | --- | --- |
| `community/v2ex.js` | V2EX | `/topics/:type?`<br>`/node/:name` | V2EX 全站热门/最新主题与指定节点 |
| `community/nga.js` | NGA 玩家社区 | `/forum/:fid/:recommend?`<br>`/post/:tid/:authorId?` | NGA 版面帖子（支持精华与主楼正文）及帖子追更 |
| `community/telegram.js` | Telegram | `/channel/:username` | 免登录订阅 Telegram 公开频道消息与图片 |
| `community/zhihu.js` | 知乎 | `/hot`<br>`/daily`<br>`/zhuanlan/:id` | 知乎热榜、知乎日报全文与知乎专栏 |
| `community/bilibili.js` | 哔哩哔哩 | `/popular`<br>`/weekly`<br>`/ranking/:rid?` | B站综合热门、每周必看与分区排行榜 |
| `community/douban.js` | 豆瓣 | `/movie/playing` `/movie/weekly`<br>`/book/rank/:type?` `/group/:id` | 豆瓣正在热映、一周口碑电影、热门图书与豆瓣小组 |
| `community/gcores.js` | 机核 GCORES | `/news` `/articles` `/radios` | 机核网游戏资讯、深度文章与播客节目 |
| `community/yystv.js` | 游研社 | `/docs`<br>`/category/:category?` | 游研社全部文章与游戏文化/评测频道 |
| `community/smzdm.js` | 什么值得买 | `/keyword/:keyword`<br>`/ranking/:rankId?/:hour?` | 什么值得买关键词好价追踪与品类排行榜 |

### 通用解析（`general/`）

| 文件 | 插件 | 路由 | 说明 |
| --- | --- | --- | --- |
| `general/css-selector.js` | 通用网页 CSS 解析器 | `/page?url=...&item=...&title=...&link=...` | 使用 CSS 选择器将任意静态网页即时转为 RSS |

## 本地索引构建

新增或修改插件后，重新生成包含 SHA-256 摘要的 `index.min.json`：

```bash
node scripts/build-index.mjs
```
