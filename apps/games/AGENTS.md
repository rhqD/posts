# 群雄之地 · 开发交接

线上入口是 [games.renhanquan.com](https://games.renhanquan.com/)。维护版本在 `rhqD/posts` 的 `apps/games/`，与博客、`/home` 院景和家庭设备控制面分别构建、发布。自由建设和人机对战在本机运行并保存。多人对战使用独立的 WebSocket 服务，部署在现有 ECS 上。联机与单机存档隔离。接手联机任务先读[联机运维](联机运维.md)。

先在仓库根目录运行 `git status -sb` 和 `git worktree list`，核对当前分支与 `origin/main`。有其他任务的未提交改动时保留现场，在基于最新主线的干净工作树里继续。只改游戏时，使用本目录的 npm 锁文件。根目录的 pnpm、Next.js、ESLint 和 `make publish` 都不负责游戏。

[玩家操作](玩法说明.md) · [Quest 3 手柄](Quest3使用说明.md) · [数值表](兵种与科技.md) · [兵种核对](兵种核对.md) · [发布、排障与回滚](OPERATIONS.md)

## 从新检出到可试玩

需要 Node.js 22.15 或更高版本。第一行从仓库根目录执行，后文命令都在 `apps/games/` 运行。

```sh
cd apps/games
npm ci
npm run build
npm test
npm run preview
```

打开 [本地菜单](http://127.0.0.1:4173/)。用 `Ctrl+C` 停止预览，或另开终端继续。端口占用可用 `PORT=4174 npm run preview`。预览只提供构建好的文件。修改源码后重新构建并刷新，封面或 MCP 下载包文件名改变时还要重启预览。

## 科技与生产

- `src/progression.ts` 的 `researchHomes` 决定跨建筑研究地点。`src/technology.ts` 用原费用、用时和收益生成对应的科技，`tower` 为哨站等级，`watch` 为大学城防科技。不要混用。旧档等级在 `restoreResearch` 映射，已支付的旧项目可在原址完成。
- `src/scholar.ts` 生成按建筑和时代排列的路线，`src/tech-art.ts` 提供共用图标。改动后用 `node reference.mjs` 更新数值表。建筑面板、科技树、VR 和 MCP 应共用模拟层的前置条件、花费与入队逻辑。
- 每座建筑由 `production()` 按 ticket 合并训练、研究与时代晋级，`workload()` 返回总占位，`queue` 只计训练人口。取消指令要携带对应的 ticket，避免延迟回执撤销下一项。回归用 `node tests/research.mjs`、离线构建后的 `node tests/research-browser.mjs` 和 `npm run test:mcp`。

## 视野与市场

- XR 对战按树根采样迷雾。`forest.ts` 仅跳过整批树根及其邻格均未探索的批次，视野版本、视角或缩放档位变化时重算。桌面按像素采样，不能套用树根裁剪。人物与骑兵的半透明剪影复用原动作和实例数据，仅近中景使用单独的低细节几何体。`npm run test:quest` 覆盖雾边、砍树、缩放、剪影切换与释放。
- `Duel.observed` 给画面和 MCP 提供资源快照。`Survey` 只在格子转暗时记下偏离原始存量的部分。地形遮罩、资源记忆按队伍共享。读取雾中资源请经过该投影，指令取目标用 `Settlement.orderTarget`，不要据实时 `removed` 推断是否还能采集。
- `src/market.ts` 持有本局唯一一份全场行情。只有 `Settlement.trade` 成功结算才更新。改变经济或侦察规则时同步检查存档、检查点、校验和、两端报价与 `tests/mcp-intelligence.mjs`。运行 `node tests/fog-browser.mjs` 验证雾中石矿和伤兵撤退开关。
- MCP 的最后敌情、指令结果与编队战线仅属于当前观察端。伤兵撤退是模拟指令，网页、VR、MCP 共用，联机服务必须认识 `retreat`。

## 战术和复盘

- `src/marches.ts` 仅追踪同次移动或攻击移动的部队，供脱节预警和 MCP 查询使用。`column` 与本地数字编队分开。报警不改变行军、选敌或指令队列。修改后用 `node tests/tactics.mjs` 验证跨席位一致性和旧档恢复，用 `node tests/fog-browser.mjs` 检查小地图下令。

- 阵型落点、姿态、护卫状态见 `src/tactics.ts`、`settlement.ts` 和 `duel.ts`。警报与界面数据在 `battle-events.ts`、`battle-hud.ts`。联机回放由 `room.ts` 在全局结算后通过 `replay.ts` 写入浏览器。不要把含邀请凭证的整个房间状态写进回放。
- 运行 `node tests/tactics.mjs`、`npm run test:mcp` 和 `npm run test:online`。后者覆盖跨语言下令、重连、原房间继续、脱机回放终局校验。投降可以在帧号不增长时结束模拟，回放需要包含这个指令边界。

- 检查点的采集与恢复在 `src/checkpoint.ts`，网页后台压缩见 `checkpoint-worker.ts` 与 `checkpoint-codec.ts`。网页和 MCP 分别由 `src/room.ts`、`mcp/room.mjs` 接入 `server/relay.py`。新增模拟状态时同时检查保存、还原和后续 30 秒的校验值。不要把本机交互、私聊或凭证写入检查点。见[检查点恢复](联机运维.md#检查点恢复)。
- 先 `npm run build`，再运行 `npm run test:checkpoints` 和 `npm run bench:checkpoints`。确保旧版指令补发、延迟观战和完整本机回放都能工作。不能用检查点代替历史指令。

## 按任务定位

表中省略路径的源码位于 `src/`。`build.mjs` 用 esbuild 内联脚本、样式、地图预览和 Three.js 授权文字。编辑 `src/` 下的源文件，避免直接改产物。

| 任务 | 代码入口 | 验证重点 |
| --- | --- | --- |
| 语言与分享 | `locale/compiler.mjs`、`locale/en.json`、`locale/page.mjs`、`locale/social.mjs` | 网站自动识别中英文，支持 `?lang=zh` 和 `?lang=en`。修改面向玩家的中文后同步词表。检查 `npm run test:web` 和 `npm run test:online`，保持跨语言校验值相同。分享图按运维指南单独导出。 |
| 主菜单与跳转 | `src/lobby.html`、`lobby.css`、`valley.jpg` → `dist/index.html`。对局模板 `src/index.html` → `dist/play.html` | 桌面、窄屏、操作指南、返回菜单。`SITE_BUILD` 控制网站和离线路径 |
| MCP 热更新 | `mcp/hot.mjs` 在无席位时切换 `runtime.mjs`，`runtime-store.mjs` 验签、缓存和自检。`mcp/release-public.pub` 为固定公钥，私钥必须留在仓库外。源码入口不热更 | `npm run test:mcp` 含临时密钥、跨版本联机、断线和再战。发布前按[签名流程](OPERATIONS.md#签署-mcp-运行时)准备清单，切勿只传 ZIP 或直接发布整个 dist |
| 图标与 MCP 下载 | `icons.mjs` 从 `src/crest.svg` 和 `src/favicon.svg` 生成图标。安装页使用 `src/mcp.html` 和 `src/mcp.css`。`mcp/package.mjs` 打包启动脚本、编译后的规则、[玩家指南](mcp/INSTALL.md)和许可 | 修改工具、规则或说明后重建并执行 `npm run test:web`，检查独立压缩包、自检、配置和窄屏。预览和发布共用 `site-files.mjs`，新增文件名按[运维指南](OPERATIONS.md)逐项授权 |
| 自由建设与人机对战 | `game.ts` → `colony.ts` 的 `frame`。每 0.05 秒推进一次 `Settlement.tick` 或 `Duel.tick`，对战由后者推进双方。`valley.ts` 的 `Valley.frame` 负责画面 | 网页和 VR 共用同一局。避免把模拟步长绑定到显示帧率，或让蓝方每步更新两次 |
| 经济、建造、行军与战斗 | `settlement.ts` 管资源、工地、队列、`Paths` 与存档。`duel.ts` 管对手、视野与胜负。`water.ts` 管航道，`ferry.ts` 管船只表现 | 伐木场和采矿场完工后自动派工、资源耗尽、过桥、跨海与中途读档 |
| 地块和建造预览 | `plots.ts` 统一坐标、占地、相交和寻路标记。`Settlement.placement` 与 `wallPlan` 返回的地块直接交给 `plot-guide.ts`，由 `Valley` 在鼠标或手柄落点附近绘制 | `node tests/settlement.mjs` 覆盖贴边、留一格、旋转、资源耗尽和读档。预览网格只在建造时显示，避免在整张地图逐格绘制 |
| 墙线和城门 | `wall-fit.ts` 共用吸附和连线逻辑，`settlement.ts` 的 `wallPlan` 逐格判定。`wall-mark.ts` 绘制地面标记，`wall-links.ts` 根据可见成墙和城门判断端柱及拐角，`wall-blocks.ts` 合批绘制完整墙格。立柱是同一墙格的模型变体。保留损伤和占地，桌面点选与手柄射线高度随模型更新。桌面和手柄共用 `Valley.wallPoint`、`Settlement.gatePlot` 和 `toggleGate` | `node tests/walls.mjs`、`node tests/settlement.mjs`、`npm run test:mcp`。离线构建后跑 `node tests/commands-browser.mjs` 和 `npm run test:quest -- --orders` |
| 兵种、时代、研究 | `roster.ts`、`progression.ts`、`technology.ts`、`ratings.ts`。菜单见 `scholar.ts`、`colony.ts` 与 `table-orders.ts` | 同类研究在同一阵营共享，现有及新建建筑都要生效。改数值后运行 `npm run reference`，检查并提交生成的 `兵种与科技.md` |
| 地图、镜头和性能 | `scale.ts` 选图，`library.ts` 展示地图，`map.ts`、`geography.ts` 管布局。`view.ts`、`navigation.ts` 管相机，`atlas.ts` 管小地图，`terrain.ts`、`forest.ts`、`crowd.ts` 管绘制 | 保留缩放、斜视与自由视角，鼠标贴边不平移。大地图测相同分辨率、画质、人数下的平均 FPS 和 P95 帧耗时，60 FPS 是优化目标 |
| Quest 3 | `quest.ts` 创建练习场。正式对局从 `colony.ts` 进入 `table.ts`。全景战场用双眼视锥并集筛选目标，`table-frame.ts` 处理地平线与战争迷雾。小地图白框仅标示中央参考范围。`table-controller.ts` 按握柄姿态绘制手柄和按键，`table-pointer.ts` 用目标射线判定命中，再把光线从模型前端画到落点，`table-orders.ts` 下令，`table-build.ts` 处理左手建造菜单的跟踪、绘制和命中，`table-panel.ts` 和 `table-chart.ts` 绘制面板和小地图 | 练习、正式对局各进出 VR 一次，检查手柄转动与按键反馈、左手菜单间距、白框外的选择和下令、按下右摇杆收放面板、缩放、俯角及退出后继续游玩 |
| 多人对战 | `game.ts` → `room.ts` → `match.ts`。桌面与 VR 经 `controls` 下令，`server/relay.py` 负责房间和指令排序。`server/pressure.py` 读取游戏进程和整机负载，容量调整请测试 `node tests/admission.mjs` 与 `node tests/capacity.mjs`。`spectator.ts` 显示观战数据，`table-orders.ts` 提供手柄观战菜单。观战链接独立，观众不参与同步投票，不能覆盖队伍迷雾。 | 保持所有玩家的固定步长与执行顺序一致。禁止按本地视角修改模拟状态。更新指令时检查服务端白名单和客户端归属判定。执行 `npm test`、服务测试和 `npm run test:online` |
| 模型和终端玩家 | [接入说明](mcp/README.md)。`mcp/server.mjs` 与 `mcp/cli.mjs` 共用 `tools.mjs`、`room.mjs` 和 `simulation.mjs`。`mcp/orders.mjs` 调用网页端的 RemoteOrders，`mcp/observations.mjs` 负责过滤视野和整理数据。`mcp/intelligence.mjs` 管理视口和战报，`changes.mjs` 记录增量，`budget.mjs` 控制单份 JSON 的长度。浏览器和无渲染客户端共用 `ruleset.mjs` | 先按联机运维配置 Python 依赖，运行 `npm run test:mcp`。新增联机动作时同步核对 `tests/mcp-actions.mjs` 的覆盖范围与 `tests/mcp.mjs` 的多端验证。调整战报时用 `tests/mcp-intelligence.mjs` 检查 8 人满人口预算、视野和同步校验值。工具注册和返回模式在 `mcp/protocol.mjs`，快照与事件分别使用 `deltas.mjs` 和 `changes.mjs`，更新配套 `mcp/river-crown/SKILL.md`。执行 `npm run bench:mcp` 对比两个固定对局。测试服务另选端口用 `RIVER_TEST_PORT=8798 npm run test:mcp`。保持 stdout 只输出 MCP 消息，工具不能选择任意服务器或读出重连凭证。 |
| 演武沙盘 | `/play.html#drill` 走 `game.ts` 的 `main`，由 `worker.ts` 和 `sim.ts` 独立模拟，统计在 `metrics.ts` | 这条路径的 Worker 和性能数字仅代表演武场景 |

## 攻城器械

- `src/siege.ts` 处理弩炮射线、下车与翻墙落点。沿用 `shelter` 存乘员，`bridgeAt` 是模拟时钟。MCP 的 `scale_wall` 通过已有 `attack` 发往所有席位。`board` 和 `unload` 共享水陆载具指令。改动后运行 `node tests/siege.mjs`、`npm run test:mcp` 和 `npm run test:checkpoints`。
- 保留稳定编号。`siege` 为近战破阵车，`breaker` 为抛射的轻型投石车，`trebuchet` 为巨型投石机。调整攻城时同步检查 `ratings.ts` 的建筑伤害、`duel.ts` 的目标与距离、`settlement.ts` 的收放动作和旧档换算、`pose.ts`、`mcp/observations.mjs`。用 `node tests/realms.mjs` 验证拆堡基准，运行 `npm run reference` 更新数值说明。增减兵种时更新玩法说明中的单个势力累计数，`tests/land.mjs` 会按势力和时代检查。

## 海战

- `roster.ts` 的 `fleetLine` 将四类战船映射到船坞研究。`duel.ts` 按当前敌对关系结算范围伤害。炮弹记录保存发射方、落点、落地时间、半径和基础伤害，同时进入单机存档与联机校验。`flights.ts`、`sea-effects.ts`、`ferry.ts` 与 `valley.ts` 只管呈现。命中判定与视角无关。
- `island-ai.ts` 管海军生产、克制与护航。更新后运行 `node tests/navy.mjs`、`npm run test:mcp`。离线构建后运行 `node tests/navy-browser.mjs`，检查 `.test/navy-*.png`。

## 联机聊天和外交

`src/comms.ts` 管大厅与战场的聊天、盟约面板和 VR 操作。`src/match.ts` 在锁步指令中处理双方关系，`src/duel.ts` 在伤害结算时复核。玩家和观众可以阅读公开聊天，观众只读。聊天内容不能作为游戏指令。房间可连续开局，浏览器和 MCP 共享同一局号、出生种子和延迟观战进度。详见[联机运维](联机运维.md)。修改后执行 `node tests/diplomacy.mjs`、服务端测试、`npm run test:online`、`npm run test:mcp` 和 `npm run test:quest -- --orders`。

## 势力扩展

当前以 1206 年为历史背景。保留早期存档与 MCP 使用的稳定标识，金朝对应 `crag`，蒙古对应 `gale`，西夏对应 `grove`，南宋对应 `tide`。显示名和地域在 JSON 中更新，专属地标由 `landmarks.ts` 生成，`estates.ts` 处理通用模型回退。

- `src/civilizations/*.json` 是随游戏编译的声明式资源包。按稳定 ID 保存与同步，中英文、徽记、加成、地标造型和专属兵数值放在包内。`ruleset.mjs` 将这些文件纳入版本校验。浏览器和独立 MCP 必须同时重建。
- [文明包指南](packs/README.md)和 `packs/examples/estuary.json` 提供接入范例。用 `npm run packs:kit` 生成离线作者包。格式定义在 `packs/schema.ts`，修改后以 `npm run packs:schema` 同步编辑器规范。`estates.ts` 处理 `hall` 与 `castle`，没有指定样式时回退通用模型。新增造型、角色骨架和机制仍需扩展引擎。
- 仅在审核后运行 `npm run packs:add -- <文件>`。唯一启用名单为 `server/civilizations.json`，按顺序决定默认席位。兵种表、护甲、网页、MCP 与转发服务共享名单。名单变动要同步转发服务并重启，见[联机运维](联机运维.md)。禁用的样例留在 `packs/examples/`。执行 `npm test`、`npm run test:mcp`、`npm run test:web`、`npm run test:online` 和服务端测试。
- `Duel.onShot` 只对渲染端发射视觉事件，`flights.ts` 负责两批实例化绘制和视野过滤。请勿让本地相机或飞行效果参与伤害结算。巨型投石机展开进度由模拟保存。

### 战术与平衡验证

- 势力包中的 `traits` 组合条件加成，`zh.trait` 和 `en.trait` 只负责说明。金朝和西夏由 `duel.ts` 的 `shieldLine`、`downhill` 按命中时的模拟状态判断。西夏比较 `map.surface` 的百分位整数，包含桥面。1 个世界单位等于 2 格。
- 蒙古使用 `build` 加旧营地 `target`，只有合法迁营才拆旧营。多人回放中要用发令方的视野和村民，失效目标必须拒绝。工地 `migrated` 控制工期和撤销退款。南宋用 `nextDuration` 预估新订单，`duration` 结算当前项目，实际出厂后才允许下一项获得 `serial`。两项状态均随建筑存档并参与联机校验。
- 运行 `npm test` 和 `npm run bench:balance`。前者含实际迁营、海岛通行、船舶排队、退款、战斗、读档与多视角校验。后者在翠河谷地对已启用的势力两两进行混编短战，传入 `-- 势力ID` 可只测涉及该方的组合，覆盖两组不同的阵容、地形、预算以及进攻和驻守。每组交换出生方向与先手，资源等权，记录最多 25 秒后的剩余生命占比之差（百分点）。该值用于发现异常，完整对局另需考虑经济、建筑和海战。
- 更改数值后重新运行 `npm run reference`，核对资源包中的中英文说明、操作提示、玩法说明与 MCP 指南。

## 地图和存档兼容

- 单机网站用 `/play.html` 进入自由建设，加 `#duel` 切到人机对战。查询串放在片段之前，例如 [黑森林对战](https://games.renhanquan.com/play.html?map=forest#duel)。`?map=` 可选 `valley`（默认 4×4 区块）、`grand`（16×16）、`highland`、`forest`、`islands`（均为 32×32）。按 N 选图。
- `scale.ts` 的 `storageKey` 按地图和模式分开保存。默认两份为 `river-crown.town.2` 和 `river-crown.duel.1`。`highland` 沿用 `huge` 前缀。网站、预览端口、局域网和离线文件的存档彼此独立。`/quest.html` 练习不写对局存档，俯角偏好单独保存。
- `colony.ts` 在运行时约每 15 秒保存，隐藏页面和退出 VR 时也会保存。读取失败会停用保存以保护旧档。排查时在隔离的浏览器上下文重现，保留原始数据，避免清空用户存储或点击「重新开局」。
- 每格边长为 0.5 个世界单位。树、金矿和石矿各占 5×5 格，浆果丛占 3×3 格。保留原始坐标和树木索引，`footprint` 将资源映射到最近的格心。模型在格内的偏移和缩放不改变占地。地块可部分重合，耗尽时需保留相邻资源仍占用的格子。
- 新木墙和石墙以 1.5 世界单位为边长，单击和拖墙共用方格，旋转恒为 0。`wallStroke` 沿长轴逐格插值，正反拖经过相同的格子。只有城门和攻城塔需要 `wallDirection` 判断墙线方向。农田、未动工的墙和友方开放的门预留建造位置，同时允许相应单位通行。
- 海岛从两座主岛和三座中立岛分别标记陆地连通区域。`geography.ts` 的海滩坐标用于道路、资源留白与电脑集结，必须保留以兼容 `tide-isles-1` 存档。不要给陆地网格开水上通道。`island-ai.ts` 通过常规船坞、运输船和乘客指令跨海。旧档里的 `voyage` 仅用于把公共渡船乘客放回出发岸。修改后跑 `tests/maps.mjs`、`tests/harbor.mjs`、`tests/match.mjs` 和 `tests/maps-browser.mjs`。
- 电脑选址走 `Settlement.vacant`，在检查视野后优先排除重叠地块，减少逐格地形采样。网页、VR 和 MCP 仍走 `placement`，保留原提示顺序。`tests/settlement.mjs` 比较两条路径，电脑额外要求没有单位占位。
- `src/reachability.ts` 只缓存已经证明互不连通的区域，按通行网格和 `Paths.rev` 隔离。改造墙、门或资源时须同步刷新通行网格。单机电脑用 `command` 保留主城目标，`breach` 临时记录要攻破的墙段。海岛登陆和陆路进攻共用这条规则，联机电脑的侦察坐标不能转为隐藏建筑 ID。运行 `node tests/breach.mjs` 覆盖封城、友军城门、破墙和途中读档。
- `Paths.reset` 计算不含建筑的自然通路，资源耗尽时从空出的地块向外扩展。`Paths.buildings` 在此基础上叠加双方城防。保留 `tests/settlement.mjs` 的默认地图绕林、林缘伐木与斜角测试，`tests/commands-browser.mjs` 会从小地图实际派一名村民绕过主城西侧树林。
- `wallPost` 仅扣除可见障碍已占的寻路格。`wallMask` 按 z 再按 x 递增以低位起存 3×3 格，511 为完整墙格，0 跳过。预览、施工、通行、城门替换和检查点保留同一占地。砍树或拆房后需要手动补缺。没有 `wallMask` 的旧墙沿用 `span`、原朝向、旧工期和旧退款额。回归时验证林缘、拐角、正反重拖、欠费、封闭、拆除和补墙。
- 建筑和农田的预览只检查敌方占位。确认建造时，`Settlement.departures` 在写入建筑网格前规划让行，使用 `Match.friendly` 区分已生效的盟约和待确认的邀请。临时路线 `exitRoute` 先于原任务执行，保留在存档中。城墙和门沿用原有规则。
- `Settlement.finishWork` 以村民为圆心，在 25 个世界单位内找建造或维修目标。普通采集接替以资源为圆心，半径 18。农田 `progress===1 && amount===0` 表示空田。`autoReseed` 是玩家偏好，`reseeding` 是已付费的单块补种工地。保留多人同时收尾、取消退款、收粮途中读档和旧档耗尽测试。
- `wildlife.ts` 管理中立野狼，不占玩家席位，使用 9000000 起的独立 ID 和中立通行层。`Duel` 和 `Match` 按固定顺序处理追击、反击与伤害。`wolf-model.ts` 只做实例化渲染。回归运行 `node tests/fields-wolves.mjs`、构建离线版后执行 `node tests/fields-browser.mjs`，同时检查 MCP 视野和房间校验。
- 训练卡与图鉴的 Shift 点击共用 `recruit`。联机用一条 `recruit` 指令的 `append` 标识批量，按执行时的空位、人口和库存逐个扣费。科技卡片效果来自 `technology.ts`、`progression.ts` 和 `roster.ts`。回归见 `tests/settlement.mjs`、`tests/match.mjs`、`tests/commands-browser.mjs`、`tests/research-browser.mjs`。
- 木墙和石墙的 `progress === 0` 表示已扣费的规划，预留建筑位置，允许单位通过。第一步施工才更新寻路。
- 城门是独立建筑。村民只能在己方已完工、未在研究的木墙或石墙上建门。预览和施工沿用墙格中心和占地，朝向由相邻墙格决定。到达工地的路线验证成功后，城门工地以新 ID 接替原墙。`gateBase` 保存原墙 ID、种类和耐久上限，原墙记录随存档保留。即使进度为零，工地也要挡路。撤销时恢复原墙、保留损伤并退回建门材料。完工后按比例结转损伤，清除 `gateBase` 并更新寻路。城门缺失 `locked` 时默认仅允许友方通过。
- 兼容旧存档中已付费的独立城门规划和 `upgrade.toGate` 改建任务。读档时保留进度，改建任务不参与全城研究去重。
- `Settlement.save` 写入 `format: 2` 和地图标识 `worldId` 对应的 `world` 字段，红方由 `Duel.snapshot` 一起保存。大地图依赖固定的树木顺序，黑森林和海岛还依赖资源点顺序。改生成算法、ID、队列或存档字段前，先用旧档做恢复测试，必要时写迁移并验证采集量、部队与双方进度。
- 城镇中心只训练村民（`worker`）。旧存档的专职单位、队列和研究在 `Settlement.restoreVillagers` 中分阵营迁移。保留 `tests/land.mjs` 的跨版本读档、退款和重复保存测试。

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

### 人机公平性回归

- 运行 `node tests/fairness.mjs`、`node tests/tactics.mjs` 和 `npm run test:mcp`。房间电脑用本席视野和 `scouted` 记忆。`Match.fog` 按席位编号独立存档，只合并己方、队友和直接盟友的视野来源。灰雾工地 `deferred` 在村民到场核验前不提供视野、占地或触发让行，失败须退款。不要用观众的渲染遮罩驱动模拟。整块建造占地按半格占用与整数雾格检查，选址建议只读。
- `Duel.beginCombat/resolveCombat` 在同一战斗步收集各方攻击再结算。先结算治疗，已触发的自爆记为己方损失，攻击仍生效。集火按最高单次有效伤害归属，等额按目标 ID 和战斗步轮换。确认战果与真实总数分开存档和传递检查点，旧存档缺失的确认数从零开始。参战端用 `events.battle()`，赛后用真实总数。
- 桌面、XR 和 MCP 共用训练逻辑。`recruit` 的 `append:true` 保留原 Shift 五连训编码，`n` 表示额外数量。规则版本随模拟代码变化，发布时需同步更新网页、联机服务和签名 MCP 包。
