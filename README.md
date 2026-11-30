# xrss-source

[XRSS](https://github.com/waittide/xrss) 的官方外部插件路由聚合仓库（类 RSSHub 的独立 **ES2023 JavaScript 模块插件**）：按领域分目录维护，每个 `.js` 文件对应一个站点解析插件（`export default definePlugin({ ... })`），可将不支持 RSS 的网站映射为标准 RSS 2.0 / Atom / JSON Feed 路由。

支持通过仓库根目录 [`index.min.json`](./index.min.json) 在 XRSS「插件路由 → 插件市场」中订阅、校验 SHA-256 并一键安装或更新，亦支持手动导入单个 `.js` 文件。

完整 SDK 类型声明见 [`types/plugin-sdk.d.ts`](./types/plugin-sdk.d.ts)，各插件通过顶部的 `/// <reference path="../types/plugin-sdk.d.ts" />` 获得完整类型提示。

## 仓库订阅地址

在 XRSS 管理端进入「插件路由 → 插件市场」，默认已内置以下订阅索引 URL：

```text
https://raw.githubusercontent.com/waittide/xrss-source/main/index.min.json
```

## 插件清单

### 编程与开发（`programming/`）

| 文件 | 插件 | 路由 | 说明 |
| --- | --- | --- | --- |
| `programming/github.js` | GitHub | `/repos/:user/:type?/:sort?`<br>`/releases/:owner/:repo`<br>`/trending/:language?/:since?` | GitHub 仓库列表、Release 说明与 Trending 网页榜单 |
| `programming/hackernews.js` | Hacker News | `/stories/:category?` | Hacker News Top / New / Best / Show / Ask 榜单 |

### 社区论坛（`community/`）

| 文件 | 插件 | 路由 | 说明 |
| --- | --- | --- | --- |
| `community/v2ex.js` | V2EX | `/topics/:type?`<br>`/node/:name` | V2EX 全站热门/最新主题与指定节点订阅 |

### 资讯媒体（`news/`）

| 文件 | 插件 | 路由 | 说明 |
| --- | --- | --- | --- |
| `news/sspai.js` | 少数派 | `/index`<br>`/matrix`<br>`/tag/:keyword`<br>`/column/:id`<br>`/topic/:id`<br>`/topics`<br>`/author/:id`<br>`/series` | 少数派首页、Matrix 精选、标签、专栏、专题、作者与付费栏目 |

### 通用解析（`general/`）

| 文件 | 插件 | 路由 | 说明 |
| --- | --- | --- | --- |
| `general/css-selector.js` | 通用网页 CSS 解析器 | `/page?url=...&item=...&title=...&link=...` | 使用 CSS 选择器将任意静态网页即时转为 RSS 路由 |

## 路由访问与订阅方式

安装插件后，在 XRSS 中有两种订阅方式：

1. **XRSS 内部原生订阅**：在「订阅源」或「插件路由 → 测试路由」中直接添加 `xrss-plugin://<plugin_id>/<route_path>`（如 `xrss-plugin://github/trending/rust/daily`），由后台调度器定期在 QuickJS 沙箱中执行解析。
2. **标准 Hub HTTP 订阅（供第三方客户端使用）**：访问 `GET /hub/<plugin_id>/<route_path>?token=<api_key>`（支持 `&format=rss|atom|json`，默认输出 RSS 2.0 XML）。

## 本地索引构建

新增或修改插件后，重新生成包含 SHA-256 摘要的 `index.min.json`：

```bash
node scripts/build-index.mjs
```
