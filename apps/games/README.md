# 群雄之地 · River Crown

独立游戏应用，域名为 [games.renhanquan.com](https://games.renhanquan.com/)。入口、依赖、存档、打包和发布均在游戏应用内管理。主站的 Next.js 构建与发布不会包含这个目录。

- `/` 为主菜单，展示游戏实景和操作指南。打开主菜单不会启动 WebGL。
- `/play.html` 为自由建设，`/play.html#duel` 为人机对战。按 N 换地图，或通过 `?map=forest`、`?map=islands` 等参数直接进入。
- [多人对战](https://games.renhanquan.com/play.html?map=grand#online)支持 2 至 8 个席位，房主可组队或添加电脑。浏览器运行模拟，现有 ECS 转发指令。环境搭建与部署见[联机运维](联机运维.md)。
- `/quest.html` 为独立练习场。Quest 浏览器中也可以从正式对局进入 VR。

[玩法说明](玩法说明.md) · [手柄与 WebXR](Quest3使用说明.md) · [兵种与科技](兵种与科技.md)

开发者和接手的 agent 请先读[开发交接](AGENTS.md)，其中列出代码入口、存档兼容规则和按任务选择的回归测试。发布前查阅[独立站运维](OPERATIONS.md)，尤其是封面读取权限和证书更新。

## 本机开发

使用 Node.js 22.15 或更新版本。在仓库根目录执行以下命令。

```sh
cd apps/games
npm ci
npm run build
npm run preview
```

在浏览器打开 [本机预览](http://127.0.0.1:4173/)。修改源码后重新运行 `npm run build` 并刷新。更换封面后请重启预览服务。使用 `PORT` 调整本机预览端口。

- `npm test` 验证游戏逻辑与地图。
- `npm run test:web` 在本机启动临时静态服务，使用 Chrome 和 Playwright 检查主菜单、对局、沙盘、地图切换与存档。需要先构建网站。可用 `PLAYWRIGHT_PATH` 指定 Playwright 模块路径。
- `npm run build:offline` 另行生成四份中文文件名的离线 HTML，供离线游玩和原有浏览器测试使用。
- `npm run quest` 自动构建离线版本并提供独立的局域网 HTTPS 练习服务，详见手柄说明。

## 独立发布

静态托管目录为 `apps/games/dist/`。游戏只读写当前浏览器、当前来源的本地存档。离线文件、本地地址和正式域名的存档彼此独立。

已配置目标桶和 CDN 后，使用有游戏桶读写权限的 ossutil v2，在本目录运行 `npm run deploy`。脚本只向杭州的 `oss://renhanquan-games/` 写入带内容哈希的封面图和三个 HTML 文件，先上传资源和对局页面，最后更新主菜单，每个文件均下载验证 SHA-256。保留旧版封面，以便已打开的页面继续使用。

CDN 将 `/` 映射到 `index.html`。更换封面会生成新的文件名，需要单独授予新图片匿名读取权限。上传后的 SHA-256 比对使用了发布凭证，另按[运维指南](OPERATIONS.md)从公网匿名验收。
