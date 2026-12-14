# 群雄之地 · 独立站运维

[开发与测试](AGENTS.md) · [线上菜单](https://games.renhanquan.com/) · [对局](https://games.renhanquan.com/play.html) · [VR 练习](https://games.renhanquan.com/quest.html)

以下命令从 `apps/games/` 执行。游戏与主站共用 Git 仓库，发布目标各自独立。推送 Git 只更新源码。根目录 `make deploy`、`make publish` 和 `scripts/deploy.sh` 面向主站。游戏发布不需要同步 Notion、院景模型或家庭网关。

以下发布流程只更新游戏前端。多人服务位于 `battle.renhanquan.com`，与家庭网关共用现有 ECS。静态资源发布不会重启对局服务。协议变更、服务自检与回滚见[联机运维](联机运维.md)。

## 生产配置与已知事项

2026-12-14 首次上线，对应 `main` 提交 [b08999e](https://github.com/rhqD/posts/commit/b08999e4cb6407e0669247a9e54beb1115f65731)。下表记录当时的有效配置，变更前核对线上实际值。

| 项目 | 生产配置 |
| --- | --- |
| DNS | `renhanquan.com` 下的 `games` 记录，CNAME 指向 `games.renhanquan.com.w.kunlunea.com`，TTL 600 秒。使用 CDN 分配的名称，节点 IP 会变化 |
| CDN | `games.renhanquan.com`，中国内地加速，HTTP 301 转 HTTPS，已启用 HTTP/2 |
| TLS | 绑定阿里云证书库中覆盖 `*.renhanquan.com` 的证书。首发证书于 **2027-02-10 20:47（北京时间）** 到期。游戏域名尚未接入主站的自动换证流程 |
| 源站 | 杭州 `oss://renhanquan-games/`，回源地址 `renhanquan-games.oss-cn-hangzhou.aliyuncs.com`，`private_oss_auth=off` |
| 访问范围 | 游戏桶 ACL 为 `private`，此桶的「阻止公共访问」已关闭。Bucket Policy 仅允许匿名 `oss:GetObject` 读取三个 HTML 和明确列出的封面对象。未授予匿名列举或写入。已发布文件也能通过 OSS 地址直接读取 |
| 首页 | CDN 的 `back_to_origin_url_rewrite` 将 `^/$` 内部改写为 `/index.html`，`flag=break`。浏览器仍显示 `/` |
| 缓存 | `/` 兜底 TTL 0、权重 10。HTML 为 `no-cache, max-age=0, must-revalidate`。`jpg` TTL 31536000 秒、权重 80，带哈希的封面为 `immutable` |

**证书维护**　提前确认新证书覆盖游戏域名，在 CDN 上为 `games.renhanquan.com` 绑定新证书，再从公网检查实际到期日。主站换证后也要单独检查游戏。复用证书库内的证书，凭证、私钥和完整云端配置输出均留在仓库之外。

## 发布前

1. 核对 `git status -sb` 和 `git rev-parse HEAD`，记录当前线上可回滚的提交。按[开发交接](AGENTS.md)执行 `npm ci`、`npm run build`、`npm test` 和 `npm run test:web`。涉及 VR 时补跑离线构建和 `npm run test:quest`。
2. 查看 `dist/index.html` 实际引用的封面。`build.mjs` 取 `src/valley.jpg` 的 SHA-256 前 12 位，首发文件为 `valley.228418508994.jpg`。构建目录可能保留旧图。
3. **换封面时先处理读取权限。** 在游戏桶现有策略中只追加新文件的精确路径，保留旧图和旧授权。用已配置的 ossutil v2 先上传新图，带上 `image/jpeg` 和 `public, max-age=31536000, immutable`。匿名下载新图并比对内容后再更新首页。`deploy.mjs` 只负责上传和带凭证回读，无法自动调整策略或证明匿名可读。新增其他静态文件时同步检查 `preview.mjs`、`deploy.mjs` 和读取策略的文件清单。

## 执行发布

仅在需要发布到生产时运行下列命令。它会先重新构建，再用本机 ossutil v2 写入游戏桶。

```sh
npm run deploy
```

上传顺序为封面、`play.html`、`quest.html`、`index.html`。每个文件回读到 `.test/verified/` 并校验 SHA-256。脚本不会删除历史文件。四次写入并非原子操作，中断时先核对已上线的内容再决定重试或回滚。

## 只读验收

在目标发布版本构建完成后运行。先看 DNS、HTTP 跳转、TLS 到期日和缓存头。期望 HTTP 首页返回 301，HTTPS 首页返回 200 和 `text/html`。

```sh
dig +short games.renhanquan.com
curl -sSI --max-time 30 http://games.renhanquan.com/
curl -fsSI --max-time 30 https://games.renhanquan.com/
openssl s_client -connect games.renhanquan.com:443 -servername games.renhanquan.com </dev/null 2>/dev/null | openssl x509 -noout -subject -enddate
```

下面通过正式域名匿名下载，解压响应并逐字节比较。应看到五行 `OK`，包括单独验证的根路径。任何差异都需要先确认本地构建版本。若本机代理导致请求超时，允许直连时可给 curl 加 `--noproxy games.renhanquan.com` 复测。

```sh
(
  set -eu
  site=https://games.renhanquan.com
  cover=$(node -e 'const html=require("node:fs").readFileSync("dist/index.html","utf8"); console.log(html.match(/valley\.[a-f0-9]{12}\.jpg/)[0])')
  mkdir -p .test/online
  for file in index.html play.html quest.html "$cover"
  do
    curl -fsS --compressed --max-time 30 "$site/$file" -o ".test/online/$file"
    cmp "dist/$file" ".test/online/$file"
    echo "OK $file"
  done
  curl -fsS --compressed --max-time 30 "$site/" -o .test/online/root.html
  cmp dist/index.html .test/online/root.html
  echo "OK /"
)
```

使用干净的浏览器配置打开菜单，进入自由建设、返回、进入人机对战、按 N 切换黑森林并刷新。确认两种进度互不覆盖。Quest Browser 分别进入练习场和正式对局，观察双眼画面，测试右扳机选择、A 下令、小地图定位、退出与继续。首发已验证公网 Chrome 和模拟 WebXR，仍需在正式域名上用头显验证实际帧率与手感。

## 故障定位和回滚

| 现象 | 优先检查 |
| --- | --- |
| 域名无法解析 | 比较 `dig @ns1.alidns.com games.renhanquan.com CNAME +short` 和本机解析。区分权威记录、递归缓存和 CDN 目标本身。只检查 `games` 记录 |
| `/index.html` 正常，`/` 返回 403 | 检查根路径回源改写是否已下发。保留桶的目录访问限制，无需开放 `ListObjects` |
| 指定文件 403 | 对比 CDN 与源站相同路径的匿名 GET。核对精确对象名、桶策略、公共访问阻止设置和回源开关。初次上线时签名回源曾失败。切换到签名模式前需核验 CDN 服务角色及实际读取结果 |
| 线上仍是旧页面 | 对照提交和上述五项比对结果，再查 HTML 缓存头与 CDN 规则。封面随内容换名，保留历史版本 |
| VR 选项不可用 | 检查证书、HTTPS 安全上下文、浏览器沉浸权限和设备能力。局域网与正式站点的入口不同，见 [Quest 说明](Quest3使用说明.md) |

回滚时在独立的干净检出中使用上一次已验证的提交，重新安装锁定依赖、构建并测试，确认旧封面仍允许读取，再按相同流程发布和验收。涉及存档格式变化时先在隔离环境验证旧客户端能安全读取新档，无法兼容时优先修复读取逻辑。回滚前端不会回滚玩家浏览器中的存档。
