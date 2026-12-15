# 群雄之地 · 文明包开发指南

一个文明包是一个 UTF-8 JSON 文件。作者可以写中英文介绍、设计城堡专属兵、选择建筑造型，也可以把多个现有机制组合起来。v1 采用随游戏构建的方式，作者只提交 JSON。游戏不在线加载陌生脚本、模型或网址。

## 从示例开始

解压开发包，用 Node.js 22.15 或更高版本在解压目录运行。检查器已经包含依赖，可以离线运行。

```sh
node check.mjs estuary.json
```

复制 `estuary.json` 为 `myrealm.json`，先修改 `id` 和 `unique.id`，再改两个语言版本的名称、说明与数值。运行 `node check.mjs myrealm.json`。遇到错误时，按提示的字段路径修改。检查器使用打包当天的启用名单检测重名，提交时维护者会用当前名单复查。`Verified` 只表示通过格式和标识校验。请同时说明想让玩家采用哪种战术、对手如何应对。

编辑器可把 `civilization.schema.json` 关联到自己的文件。不要在包内加 `$schema` 等额外字段。编辑器检查结构和范围，命令行还检查重名、模型是否匹配和跨字段约束。

示例「泽川社」有一种城堡弓手。所有远程步兵的木材费用减少 5%，专属兵的 50 木材四舍五入后实付 48。它同时使用迁营和高地两项机制，迁营只对伐木场生效。未指定模型时会用通用造型。示例不在正式名单中。

## 文件约定

| 字段 | 含义 |
| --- | --- |
| `schemaVersion`、`version` | 前者固定为 1。后者为作者发布的正整数版本，初版用 1，每次修改递增。 |
| `id`、`unique.id` | 全局唯一，2 至 32 个小写英文字母或数字，首字符为字母。兵种 ID 也要以字母结尾。不能碰撞内置名称或其他包的 ID。发布后保持稳定。 |
| `author`、`color` | 署名可省略。颜色用 `#RRGGBB`，用于徽记与兵种外观。 |
| `zh`、`en` | 各含 `name` 名称、`place` 地域、`seal` 短徽记、`focus` 战术方向、`description` 常驻效果、`trait` 条件效果、`unit` 兵种名称、`detail` 兵种说明。使用纯文本，变更规则后同时更新两份说明。 |
| `families` | 常驻费用与属性加成的适用类别。可选 `foot` 步兵、`horse` 骑兵、`ranged` 远程步兵、`engine` 攻城、`navy` 船只、`civil` 经济、`support` 辅助。 |
| `discount` | 可省略。`resource` 是 `food`、`wood`、`gold` 或 `stone`，`percent` 是减免百分数，范围 0 至 30。 |
| `bonuses` | 可省略。`speed` 是移速加成百分数。`range`、`meleeArmor`、`pierceArmor` 是射程、近防、远防的固定增量。 |
| `buildings` | 可分别给 `hall` 和 `castle` 选择 `jin`、`mongol`、`xia` 或 `song` 预设，缺省项使用通用模型。 |
| `unique` | 每方一种城堡时代在城堡训练的专属兵，按类别共享通用研究。 |
| `traits` | 条件机制独立于顶层 `families`。可以组合，也可以填 `{}`。 |

单文件最多 32 KiB。字段名和标识区分大小写。说明文字不能含 HTML 标签、控制字符或表格分隔符。请使用自己的文字，并确保有权分享。

## 专属兵与条件机制

`unique.family` 可选 `foot`、`horse`、`ranged` 或 `engine`。可选 `model` 对应 `armored`、`steppe`、`highland` 或 `covered`，模型必须匹配类别。将 `model` 整项省略即可复用此类别的通用造型。

- `cost` 按食物、木材、黄金、石料排列，至少一项大于零。`time` 是训练秒数。`hp` 为生命值，`speed` 为每秒移动的世界单位数。
- `power` 是基础攻击，`reach` 是距离，`interval` 是攻击间隔秒数。`armor` 按近防、远防排列，`structure` 为对建筑的伤害倍率，`bonus` 为享有克制加成的目标类别，可填空数组。
- 平面距离 1 个世界单位相当于地图 2 格。`timePercent` 填剩余耗时比例，例如 80 表示使用原工期的 80%。

| 机制 | 触发与参数 |
| --- | --- |
| `shieldLine` | 半径 `radius` 内有至少 `minimum` 名己方步兵驻守时远防增加 `armor`，人数包括自身。 |
| `highGround` | 远程步兵比陆地目标高至少 `height` 时伤害增加 `power`。高差按地表高度计算，最多两位小数。 |
| `relocate` | `kinds` 从 `lumber`、`quarry`、`mill` 选择。`radius` 限制可派遣村民距原营地的距离，`wood` 为迁移费用，`timePercent` 决定重建工期。 |
| `serial` | `families` 指定受益类别。前一单位完成时同一建筑队首仍是同一兵种，下一件使用 `timePercent` 指定的工期。 |

## 维护者接入与复测

以下命令需要完整仓库。进入 `apps/games`，运行 `npm ci` 安装依赖。在独立的测试检出中先检查，再把已审核的文件加入该检出。示例路径可替换为作者提交的文件。

```sh
npm run packs:check -- packs/examples/estuary.json
npm run packs:add -- packs/examples/estuary.json
npm run packs:check
npm run test:packs
npm run build
npm run preview
```

在本地菜单选择新势力，核对中英文、兵种图鉴、实付费用、训练队列、撤销、存读档及缺省模型。另开终端运行以下命令，替换示例 ID。浏览器测试需要本机的 Chrome 及 Playwright 环境。

```sh
RIVER_TEST_PACK=estuary node tests/realms-browser.mjs
npm run bench:balance -- estuary
npm test
npm run test:web
npm run test:mcp
RIVER_TEST_PACK=estuary npm run test:online
npm run reference
```

平衡测试对每个对手交换先手与出生方向，比较混编短战的剩余生命比例，单位为百分点。另行测试开局经济、量产速度、海岛和组队协同。MCP 用 `list_actions` 查看 `factions`，用 `get_catalog` 查询 `{"category":"units","ids":["reedbow"]}`，避免只查到第一页。

- `packs:add` 创建 `src/civilizations/<id>.json` 并追加到 `server/civilizations.json`，拒绝覆盖已启用包。更新现有包时编辑原文件并递增版本，运行不带路径的 `packs:check`。启用名单最多 64 个，保持顺序稳定。候选稿放在启用目录之外。
- 启用名单和资源内容共同决定联机规则版本。浏览器和 MCP 必须从同一份源码构建。名单变化时按《联机运维》部署名单与转发服务，确保无进行中的对局再重启。存档依赖稳定 ID，移除前安排迁移。
- 维护者修改 `packs/schema.ts` 后用 `npm run packs:schema` 更新编辑器规范。运行 `npm run packs:kit` 会生成 `.test/river-crown-packs.zip`，仅包含说明、示例、规范、检查器及依赖许可。
