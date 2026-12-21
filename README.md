# 鲤鱼炫 · 蓝色鱼塘｜独立静态预览

在线观看：**https://ratrme.github.io/liyuxuan-pond-preview/**

这是从本地 `feat/liyuxuan-blue-pond-redesign` 分支导出的**独立、只读、可公开访问的设计预览**。它不是原项目的生产站，也不会写入任何线上数据。

## 预览里有什么

- 新版浅蓝／暖白与暗色两套主题，首页、档案、视频、图库、留言、投稿六个页面。
- 从本地预览接口抓取的一份数据快照：切片、图库、漂流瓶留言、梗百科等。
- 快照引用的全部上传图片与头像已下载到 `docs/uploads/`，不依赖 `nncm.top` 的图片外链。
- 页面底部有一条小型“静态预览”提示，明确数据时间和只读状态，可手动关闭。
- 对搜索引擎设置了 `noindex`；仓库和站点本身是公开的，拿到链接即可访问。

## 哪些不能用

GitHub Pages 只能托管静态文件。`docs/preview-shim.js` 会拦截页面里的 `/api/*` 请求：

- 读取主播数据时返回 `docs/preview-data/cosmos-star-liyuxuan.json` 的静态快照。
- 点赞、留言、投稿、上传、下载计数等写操作统一返回“只读静态预览”，不会改动线上数据。
- 不提供管理员登录。顶部与页脚的“牛牛宇宙 / 数据看板 / 管理员后台”链接指向实际站点 `https://nncm.top`。
- “开播中”、陪伴时长、弹幕数等是生成快照那一刻的值，不会实时更新。

## 重新生成快照

需要 Node.js 24+。先确保原项目的本地预览在 `http://127.0.0.1:3000` 运行，再执行：

```powershell
cd D:\code\liyuxuan-pond-preview
node tools/export-preview.mjs
```

脚本默认从同级目录 `..\niuniuweb` 读取新版页面源码，重新请求本地只读接口、下载快照引用的媒体图片，并重建整个 `docs/`。可用环境变量 `PREVIEW_SOURCE`、`PREVIEW_ORIGIN`、`PREVIEW_MEDIA_ORIGIN`、`PREVIEW_BASE` 覆盖路径。仓库名变化时请同步调整 `PREVIEW_BASE`，并更新 `preview/preview-shim.js`、`preview/preview.css`、`tools/export-preview.mjs` 中相关路径与 README 链接。

## 发布方式

GitHub Pages 设置为 **Deploy from a branch → `main` → `/docs`**。更新时：

```powershell
git add docs README.md tools preview
git commit -m "chore: refresh static preview snapshot"
git push
```

## 来源与许可

- 页面设计与代码来自 `Ratrme/niuniuweb` 的 `feat/liyuxuan-blue-pond-redesign` 分支，原始项目为 `Soonkeira/niuniuweb`（MIT，Copyright (c) 2026 Soonkeira；许可证见 [LICENSE](LICENSE)）。
- 站点内容、图片、主播与粉丝资料仅用于非官方粉丝站预览；如权利人要求下架，请联系仓库维护者。
- 与原始生产站、上游作者或主播本人没有隶属关系。
