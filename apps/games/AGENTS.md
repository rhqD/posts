# 群雄之地 · 开发交接

线上入口是 [games.renhanquan.com](https://games.renhanquan.com/)。维护版本在 `rhqD/posts` 的 `apps/games/`，与博客、`/home` 院景和家庭设备控制面分别构建、发布。自由建设和人机对战在本机运行并保存。多人对战使用独立的 WebSocket 服务，部署在现有 ECS 上。联机与单机存档隔离。接手联机任务先读[联机运维](联机运维.md)。

先在仓库根目录运行 `git status -sb` 和 `git worktree list`，核对当前分支与 `origin/main`。有其他任务的未提交改动时保留现场，在基于最新主线的干净工作树里继续。只改游戏时，使用本目录的 npm 锁文件。根目录的 pnpm、Next.js、ESLint 和 `make publish` 都不负责游戏。

[玩家操作](玩法说明.md) · [Quest 3 手柄](Quest3使用说明.md) · [数值表](兵种与科技.md) · [发布、排障与回滚](OPERATIONS.md)

## 从新检出到可试玩

需要 Node.js 22.15 或更高版本。第一行从仓库根目录执行，后文命令都在 `apps/games/` 运行。

```sh
cd apps/games
npm ci
npm run build
npm test
npm run preview
```

打开 [本地菜单](http://127.0.0.1:4173/)。用 `Ctrl+C` 停止预览，或另开终端继续。端口占用可用 `PORT=4174 npm run preview`。预览只提供构建好的文件。修改源码后重新构建并刷新，封面文件名改变时还要重启预览。

## 按任务定位

表中省略路径的源码位于 `src/`。`build.mjs` 用 esbuild 内联脚本、样式、地图预览和 Three.js 授权文字。编辑 `src/` 下的源文件，避免直接改产物。

| 任务 | 代码入口 | 验证重点 |
| --- | --- | --- |
| 主菜单与跳转 | `src/lobby.html`、`lobby.css`、`valley.jpg` → `dist/index.html`。对局模板 `src/index.html` → `dist/play.html` | 桌面、窄屏、操作指南、返回菜单。`SITE_BUILD` 控制网站和离线路径 |
| 自由建设与人机对战 | `game.ts` → `colony.ts` 的 `frame`。每 0.05 秒推进一次 `Settlement.tick` 或 `Duel.tick`，对战由后者推进双方。`valley.ts` 的 `Valley.frame` 负责画面 | 网页和 VR 共用同一局。避免把模拟步长绑定到显示帧率，或让蓝方每步更新两次 |
| 经济、建造、行军与战斗 | `settlement.ts` 管资源、工地、队列、`Paths` 与存档。`duel.ts` 管对手、视野与胜负。`water.ts` 管航道，`ferry.ts` 管船只表现 | 伐木场和采矿场完工后自动派工、资源耗尽、过桥、跨海与中途读档 |
| 地块和建造预览 | `plots.ts` 统一坐标、占地、相交和寻路标记。`Settlement.placement` 与 `wallPlan` 返回的地块直接交给 `plot-guide.ts`，由 `Valley` 在鼠标或手柄落点附近绘制 | `node tests/settlement.mjs` 覆盖贴边、留一格、旋转、资源耗尽和读档。预览网格只在建造时显示，避免在整张地图逐格绘制 |
| 墙线和城门 | `walls.ts` 管墙段几何，`wall-fit.ts` 计算拖墙与林缘、已有墙段的接缝，`wall-mark.ts` 批量绘制地面标记。`settlement.ts` 的 `wallPlan` 逐段判定，`Paths` 管树木接缝和双方通行。桌面和手柄共用 `Valley.placement`、`Settlement.gatePlot` 和 `toggleGate` | `node tests/settlement.mjs` 验证封闭院落和读档。离线构建后跑 `node tests/commands-browser.mjs` 和 `npm run test:quest -- --orders` |
| 兵种、时代、研究 | `roster.ts`、`progression.ts`、`technology.ts`、`ratings.ts`。菜单见 `scholar.ts`、`colony.ts` 与 `table-orders.ts` | 同类研究在同一阵营共享，现有及新建建筑都要生效。改数值后运行 `npm run reference`，检查并提交生成的 `兵种与科技.md` |
| 地图、镜头和性能 | `scale.ts` 选图，`library.ts` 展示地图，`map.ts`、`geography.ts` 管布局。`view.ts`、`navigation.ts` 管相机，`atlas.ts` 管小地图，`terrain.ts`、`forest.ts`、`crowd.ts` 管绘制 | 保留缩放、斜视与自由视角，鼠标贴边不平移。大地图测相同分辨率、画质、人数下的平均 FPS 和 P95 帧耗时，60 FPS 是优化目标 |
| Quest 3 | `quest.ts` 创建练习场。正式对局从 `colony.ts` 进入 `table.ts`。`table-pointer.ts` 处理射线，`table-orders.ts` 下令，`table-panel.ts` 和 `table-chart.ts` 绘制面板和小地图 | 练习、正式对局各进出 VR 一次，检查选择、下令、缩放、俯角、退出后继续游玩 |
| 多人对战 | `game.ts` → `room.ts` → `match.ts`。桌面与 VR 经 `controls` 下令，`server/relay.py` 负责房间和指令排序。 | 保持所有玩家的固定步长与执行顺序一致。禁止按本地视角修改模拟状态。更新指令时检查服务端白名单和客户端归属判定。执行 `npm test`、服务测试和 `npm run test:online` |
| 演武沙盘 | `/play.html#drill` 走 `game.ts` 的 `main`，由 `worker.ts` 和 `sim.ts` 独立模拟，统计在 `metrics.ts` | 这条路径的 Worker 和性能数字仅代表演武场景 |

## 地图和存档兼容

- 单机网站用 `/play.html` 进入自由建设，加 `#duel` 切到人机对战。查询串放在片段之前，例如 [黑森林对战](https://games.renhanquan.com/play.html?map=forest#duel)。`?map=` 可选 `valley`（默认 4×4 区块）、`grand`（16×16）、`highland`、`forest`、`islands`（均为 32×32）。按 N 选图。
- `scale.ts` 的 `storageKey` 按地图和模式分开保存。默认两份为 `river-crown.town.2` 和 `river-crown.duel.1`。`highland` 沿用 `huge` 前缀。网站、预览端口、局域网和离线文件的存档彼此独立。`/quest.html` 练习不写对局存档，俯角偏好单独保存。
- `colony.ts` 在运行时约每 15 秒保存，隐藏页面和退出 VR 时也会保存。读取失败会停用保存以保护旧档。排查时在隔离的浏览器上下文重现，保留原始数据，避免清空用户存储或点击「重新开局」。
- 每格边长为 0.5 个世界单位。树、金矿和石矿各占 5×5 格，浆果丛占 3×3 格。保留原始坐标和树木索引，`footprint` 将资源映射到最近的格心。模型在格内的偏移和缩放不改变占地。地块可部分重合，耗尽时需保留相邻资源仍占用的格子。
- 新建筑与拖墙起止点吸附到格心。标准直墙和城门占 7×3 格，相邻段共享端柱。斜墙保留连续的朝向和段距，用 `covers` 计算占地。新建、读档和双方通行都使用同一套地块。农田、未动工的墙和友方开放的门预留建造位置，同时允许相应单位通行。
- `Paths.reset` 计算不含建筑的自然通路，资源耗尽时从空出的地块向外扩展。`Paths.buildings` 在此基础上叠加双方城防。保留 `tests/settlement.mjs` 的默认地图绕林、林缘伐木与斜角测试，`tests/commands-browser.mjs` 会从小地图实际派一名村民绕过主城西侧树林。
- 从树林拖到另一片树林时，`fitWoodlines` 沿拖动方向投影树格和已有己方墙段，合并相接的占地，只在空隙里生成新段。林缘墙段的 `span` 是沿墙方向的世界长度，`w` 和 `d` 为旋转后的包围尺寸。旧墙缺少 `span` 时按标准长度处理。预览、施工、模型、城门施工、通行和存档都要保留实际段长。单击放置仍用标准段。回归时从树内拖到树内，用双方寻路验证封闭，检查反向重拖、欠费、取消和砍树后开路。
- 木墙和石墙的 `progress === 0` 表示已扣费的规划，预留建筑位置，允许单位通过。第一步施工才更新寻路。
- 城门是独立建筑。农民或营造师只能在己方已完工、未在研究的木墙或石墙上建门。预览和施工沿用墙段的中心、朝向和占地。到达工地的路线验证成功后，城门工地以新 ID 接替原墙。`gateBase` 保存原墙 ID、种类和耐久上限，原墙记录随存档保留。即使进度为零，工地也要挡路。撤销时恢复原墙、保留损伤并退回建门材料。完工后按比例结转损伤，清除 `gateBase` 并更新寻路。城门缺失 `locked` 时默认仅允许友方通过。
- 兼容旧存档中已付费的独立城门规划和 `upgrade.toGate` 改建任务。读档时保留进度，改建任务不参与全城研究去重。
- `Settlement.save` 写入 `format: 2` 和地图标识 `worldId` 对应的 `world` 字段，红方由 `Duel.snapshot` 一起保存。大地图依赖固定的树木顺序，黑森林和海岛还依赖资源点顺序。改生成算法、ID、队列或存档字段前，先用旧档做恢复测试，必要时写迁移并验证采集量、部队与双方进度。

## 按改动选择测试

`npm test` 跑模拟逻辑。浏览器测试使用已安装的 Google Chrome，Playwright 和 IWER 在临时目录安装。以下命令在同一终端运行，新终端要重新设置 `PLAYWRIGHT_PATH`。

```sh
npm install --prefix .test/xr-tools --ignore-scripts --no-audit --no-fund playwright@1.62.1 iwer@2.9.2
export PLAYWRIGHT_PATH="$PWD/.test/xr-tools/node_modules/playwright"
npm run build
npm run test:web
npm run build:offline
node tests/restore-camera.mjs
npm run test:quest
```

| 场景 | 命令与预期 |
| --- | --- |
| 网站 | `npm run test:web` 自启临时 HTTP 服务，检查菜单、帮助、练习入口、两种对局、换图和存档。截图在 `.test/web-*.png` |
| 离线对局 | 先用 `npm run build:offline` 生成三个对局 HTML 和一个 VR 练习 HTML。`npm run test:browser` 跑整套桌面回归。旧档恢复后移动镜头卡死时先跑 `node tests/restore-camera.mjs`，检查树木索引与 `Valley.hit` |
| 地图和负载 | 离线构建后分别运行 `node tests/maps-browser.mjs`、`node tests/grand-browser.mjs --huge`、`node tests/huge-battle-browser.mjs`。`npm run test:visuals` 记录画面和帧耗时 |
| VR | `npm run test:quest` 用 IWER 模拟 Quest 3。`npm run quest` 会先构建离线页面，默认以局域网 HTTPS 8443 提供 `/` 练习和 `/play` 对局。测试脚本的 HTTPS 参数会查找本机测试证书，仅用于该局域网服务。实机检查舒适度、手柄和持续帧率 |

交接时记录所测构建、地图、模式、设备和失败步骤。区分 Git 提交、OSS 发布和线上验证。只改文档无需发版。`.test/` 包含临时证书、截图和验证文件。该目录、`dist/` 与离线 HTML 都留在本地。
