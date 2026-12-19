# 群雄之地 · 独立站运维

[开发与测试](AGENTS.md) · [线上菜单](https://games.renhanquan.com/) · [对局](https://games.renhanquan.com/play.html) · [VR 练习](https://games.renhanquan.com/quest.html) · [MCP 安装](https://games.renhanquan.com/mcp.html)

首页静态写入 Open Graph 和 X 大图标签，分享 [游戏首页](https://games.renhanquan.com/) 即可。私人邀请和观战链接仅发给受邀者。预览采用英文图和双语游戏名，客户端界面按浏览器偏好展示。素材为 `src/valley.jpg`、`src/crest.svg`。修改 `locale/card.html` 后，用已配置的 Playwright 和 Chrome 执行 `node locale/card.mjs`，确认 1200 × 630 的 `locale/share.jpg` 后一并保存。构建将其输出为带哈希的 JPEG，发布时仅追加这一文件名和新客户端下载包的匿名读权限，先检查资源可访问再更新页面。

以下命令从 `apps/games/` 执行。游戏与主站共用 Git 仓库，发布目标各自独立。推送 Git 只更新源码。根目录 `make deploy`、`make publish` 和 `scripts/deploy.sh` 面向主站。游戏发布不需要同步 Notion、院景模型或家庭网关。

以下发布流程只更新游戏前端。多人服务位于 `battle.renhanquan.com`，与家庭网关共用现有 ECS。静态资源发布不会重启对局服务。协议变更、服务自检与回滚见[联机运维](联机运维.md)。

## 生产配置与已知事项

2026-12-14 首次上线，对应 `main` 提交 [b08999e](https://github.com/rhqD/posts/commit/b08999e4cb6407e0669247a9e54beb1115f65731)。下表记录游戏站的配置，变更前核对线上实际值。

| 项目 | 生产配置 |
| --- | --- |
| DNS | `renhanquan.com` 下的 `games` 记录，CNAME 指向 `games.renhanquan.com.w.kunlunea.com`，TTL 600 秒。使用 CDN 分配的名称，节点 IP 会变化 |
| CDN | `games.renhanquan.com`，中国内地加速，HTTP 301 转 HTTPS，已启用 HTTP/2 |
| TLS | 绑定阿里云证书库中覆盖 `*.renhanquan.com` 的证书。首发证书于 **2027-02-10 20:47（北京时间）** 到期。游戏域名尚未接入主站的自动换证流程 |
| 源站 | 杭州 `oss://renhanquan-games/`，回源地址 `renhanquan-games.oss-cn-hangzhou.aliyuncs.com`，`private_oss_auth=off` |
| 访问范围 | 游戏桶 ACL 为 `private`，此桶的「阻止公共访问」已关闭。Bucket Policy 仅允许匿名 `oss:GetObject` 读取逐项列出的四个 HTML、图标、站点清单、带哈希的封面、分享图、MCP 下载包、按摘要命名的运行时和签名更新清单。未授予匿名列举或写入。已发布文件也能通过 OSS 地址直接读取 |
| 首页 | CDN 的 `back_to_origin_url_rewrite` 将 `^/$` 内部改写为 `/index.html`，`flag=break`。浏览器仍显示 `/` |
| 缓存 | `/` 兜底 TTL 0、权重 10。HTML 为 `no-cache, max-age=0, must-revalidate`。`jpg` TTL 31536000 秒、权重 80，带哈希的封面、分享图和 ZIP 在源站设置 `immutable`，其余对象使用 `no-cache` |

**证书维护**　提前确认新证书覆盖游戏域名，在 CDN 上为 `games.renhanquan.com` 绑定新证书，再从公网检查实际到期日。主站换证后也要单独检查游戏。复用证书库内的证书，凭证、私钥和完整云端配置输出均留在仓库之外。

## 发布前

1. 核对 `git status -sb` 和 `git rev-parse HEAD`，记录当前线上可回滚的提交。按[开发交接](AGENTS.md)执行 `npm ci`、`npm run build`、`npm test` 和 `npm run test:web`。涉及 VR 时补跑离线构建和 `npm run test:quest`。
2. 用 `node site-files.mjs` 列出当次构建使用的文件。封面与 MCP 包名包含 SHA-256 前 12 位。构建目录可能保留旧文件。只发布清单中的文件。
3. 检查 `mcp.html` 的版本与 `node --input-type=module -e 'import {ruleset} from "./ruleset.mjs";console.log(ruleset)'` 一致。下载包只含 `river-crown.mjs`、玩家指南、`river-crown/SKILL.md` 和第三方许可。源码、云凭据和本地配置均不得加入下载包。

## 签署 MCP 运行时

`npm run build` 生成独立启动器 ZIP、`river-crown-runtime.<64 位 SHA-256>.bin` 和本地构建记录 `dist/mcp-current.json`。构建和测试不需要私钥。启动器内置相同的压缩代码和 `mcp/release-public.pub` 公钥。运行时以玩家本机权限执行，只签署已审查、已测试的代码。

1. 发布机从 `~/.config/river-crown/release/ed25519.pem` 读取私钥，也可通过 `RIVER_SIGNING_KEY` 指定仓库外的文件。权限设为 0600，单独加密备份。切勿将私钥放入 Git、dist、云桶、运行时或测试包。现有公钥已固定，勿重新初始化。换钥或启动器接口不兼容需要用户手动更换 ZIP。
2. 确认 `dist/river-crown-updates.json` 是上次正式清单。新工作树先从线上或发布留档取得上一份清单，保留在 `.test/previous.json`。仅在全站首次签名且没有任何历史时使用 `npm run mcp:sign -- --first`，不得用它绕过取回历史失败。
3. 在同一次构建上运行 `npm run mcp:sign`，使用独立的上一份清单时运行 `npm run mcp:sign -- .test/previous.json`。脚本比对源码重建的运行时、页面摘要和包体，验证历史及密钥，然后生成含递增序号和最近 8 份运行时的 Ed25519 签名清单。不要把未发布过的试验包列入历史。重复发布已签署的相同构建时可直接复用该清单。
4. 执行 `node tests/distribution.mjs` 与 `node site-files.mjs`，确认清单与当前二进制都在允许列表里。上传脚本拒绝缺签或版本不一致的发布。本地预览允许无签名构建，自动隐藏不匹配的清单。

回滚时使用保留的正确代码和运行时，基于最新正式历史签出更大的序号，重新发布，不能仅恢复旧清单。已接受较新序号的机器会拒绝倒退。同一规则编号的工具更新仍然使用新的完整摘要。更新清单和运行时均由静态站提供，中继只负责在入房前返回所需规则编号。

## 执行发布

使用本机配置的 ossutil v2。先上传静态资源，给新的公开对象授权并验证，最后发布页面。每次使用同一份构建产物。

1. 运行 `node deploy.mjs --assets`，上传封面、ZIP、不可变运行时、图标及站点清单。
2. 对照游戏桶现有策略，仅为缺少权限的清单文件名追加精确的匿名 `oss:GetObject` 路径。保留已有授权。不要开放目录、通配符或整个桶。特别留意新版 ZIP、封面、运行时和固定名称 `river-crown-updates.json`。不要开放 `mcp-current.json`。发布脚本不会修改权限。
3. 从正式域名匿名下载所有资源并比对内容，确认无 403 后运行 `node deploy.mjs --pages`。按 `mcp.html`、`play.html`、`quest.html`、`index.html` 的顺序发布，最后切换 `river-crown-updates.json`。保持清单每次重新验证，CDN 刷新时包含该路径。所有文件名已有权限且构建与签名一致时也可以用 `npm run deploy`。
4. 每个文件均使用发布凭据回读至 `.test/verified/`，核对 SHA-256。分次上传无法保证原子性，中断时先核对已上线的内容再决定重试或回滚。保留旧版封面、下载包和历史清单引用的运行时。

## 只读验收

在目标发布版本构建完成后运行。先看 DNS、HTTP 跳转、TLS 到期日和缓存头。期望 HTTP 首页返回 301，HTTPS 首页返回 200 和 `text/html`。

```sh
dig +short games.renhanquan.com
curl -sSI --max-time 30 http://games.renhanquan.com/
curl -fsSI --max-time 30 https://games.renhanquan.com/
openssl s_client -connect games.renhanquan.com:443 -servername games.renhanquan.com </dev/null 2>/dev/null | openssl x509 -noout -subject -enddate
```

下面通过正式域名匿名下载，解压响应并逐字节比较。清单中的每一项和根路径均应输出 `OK`。任何差异都需要先确认本地构建版本。若本机代理导致请求超时，允许直连时可给 curl 加 `--noproxy games.renhanquan.com` 复测。

```sh
(
  set -eu
  site=https://games.renhanquan.com
  mkdir -p .test/online
  node site-files.mjs > .test/online/list.txt
  while IFS= read -r file
  do
    curl -fsS --compressed --max-time 30 "$site/$file" -o ".test/online/$file"
    cmp "dist/$file" ".test/online/$file"
    echo "OK $file"
  done < .test/online/list.txt
  curl -fsS --compressed --max-time 30 "$site/" -o .test/online/root.html
  cmp dist/index.html .test/online/root.html
  echo "OK /"
)
```

用干净的浏览器配置打开菜单，检查标签页图标。点击「MCP 安装」，下载并解压，在解压目录运行 `node river-crown.mjs --check`。对照安装页的规则版本。运行 `node river-crown.mjs --update`，确认 ok 为 true 且 sha256 与本次运行时完整摘要一致。回到菜单，进入自由建设、返回、进入人机对战、按 N 切换黑森林并刷新。确认两种进度互不覆盖。Quest Browser 分别进入练习场和正式对局，观察双眼画面，测试右扳机选择、A 下令、小地图定位、退出与继续。首发已验证公网 Chrome 和模拟 WebXR，仍需在正式域名上用头显验证实际帧率与手感。

## 故障定位和回滚

| 现象 | 优先检查 |
| --- | --- |
| 域名无法解析 | 比较 `dig @ns1.alidns.com games.renhanquan.com CNAME +short` 和本机解析。区分权威记录、递归缓存和 CDN 目标本身。只检查 `games` 记录 |
| `/index.html` 正常，`/` 返回 403 | 检查根路径回源改写是否已下发。保留桶的目录访问限制，无需开放 `ListObjects` |
| 指定文件 403 | 对比 CDN 与源站相同路径的匿名 GET。核对精确对象名、桶策略、公共访问阻止设置和回源开关。初次上线时签名回源曾失败。切换到签名模式前需核验 CDN 服务角色及实际读取结果 |
| 线上仍是旧页面 | 对照提交和上述逐项比对结果，再查 HTML 缓存头与 CDN 规则。封面随内容换名，保留历史版本 |
| VR 选项不可用 | 检查证书、HTTPS 安全上下文、浏览器沉浸权限和设备能力。局域网与正式站点的入口不同，见 [Quest 说明](Quest3使用说明.md) |

回滚时在独立的干净检出中使用上一次已验证的提交，重新安装锁定依赖、构建并测试，确认旧封面与旧 ZIP 仍允许读取，再按相同流程发布和验收。涉及存档格式变化时先在隔离环境验证旧客户端能安全读取新档，无法兼容时优先修复读取逻辑。回滚前端不会回滚玩家浏览器中的存档。
