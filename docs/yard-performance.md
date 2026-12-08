# /home 3D 渲染架构与性能约定

本文记录 `/home` 页面（`src/components/yard/`）的渲染性能设计、已踩过的坑与修改边界，方便后续维护者改动模型、灯光或环境时不引入回退。

Blender 侧 GLB 导出规则（合批、背面剔除、玻璃识别、共享实例减面）见邻仓 `../yabai_home/docs/WEB_EXPORT.md`。

## 实测基线（2026-12，Apple M4 Pro · Chrome ANGLE Metal · 1440×900）

| 指标 | 优化前 | 优化后 |
| --- | --- | --- |
| GLB 体积 | 4.503 MB | **2.351 MB** (-48%) |
| 节点 Primitive / 双面 Primitive | 800 / 800 | **184 / 32** (-77% / -96%) |
| 实例总三角面（GLB） | 959,986 | **494,522** (-48.5%) |
| 冷启动耗时（本地） | 3,369 ms（5,311 draws） | **388 ms**（229 draws，**8.7×**） |
| `all`（园景）draws / GPU | 896 / 13.57 ms | **135 / 6.42 ms** |
| `landscape`（山水）draws / GPU | 903 / 11.28 ms | **135 / 3.27 ms** |
| `yard`（院子）draws / 空闲渲染(2s) | 380 / 56 次 | **97 / 0 次** |
| `attic`（阁楼）draws / GPU | 243 / 9.41 ms | **96 / 4.88 ms** |
| `waterfall`（瀑布）draws / GPU | 81 / 6.34 ms | **18 / 2.19 ms** |
| 切换任意灯具（8 组逐一 & 叠加） | 首次卡顿 0.5–2.3 s | **0 次着色器编译，1.0–4.1 ms CPU** |

## 1. 固定轻量灯光池（为什么不能动态开关 `light.visible`）

`src/components/yard/yard-scene.ts` 使用**固定数量**的直接光源池，整个会话期间着色器数量锁死（约 30 个 WebGL program）：

- 1 盏 `DirectionalLight`（太阳，2048×2048 阴影，移动 > 0.25° 且非室内/非拖拽态才刷新）
- 1 盏 `SpotLight`（西墙投光灯 `floodlight`，512×512 阴影，附自定义矩形投影贴图）
- `spotPool`：2 盏带 512×512 阴影的 `SpotLight`，按相机距离动态租借给当前开启且最近的 2 个聚光灯具（并优先保持已有租约，避免转动视角时阴影反复重绘）
- `gatePool`：2 盏不投阴影的 `PointLight`（院门柱灯）

总计 **4 张阴影贴图**。加载遮罩关闭前执行一次 `await renderer.compileAsync(scene, camera)` + 一次 `renderer.render(scene, camera)` 预热 GPU 管线。

### 为什么不能给每盏灯建独立 `Light` 再切换 `visible`

1. **组合爆炸重编译**：Three.js 把 `(numSpotLights, numSpotLightShadows, numPointLights)` 编进着色器宏，开关不同灯具组合会让 program 数从 21 涨到 189，每次新组合触发 1.5–2.3 s 主线程同步冻结。
2. **Apple Metal 延迟管线编译**：在 macOS Chrome（ANGLE Metal）上，`renderer.compileAsync()` 不会提前编译所有 `MTLRenderPipelineState`，首次真正 `drawElements` 时仍会同步卡顿 ~470 ms（曾在点击「二楼阳台」时复现）。

因此必须坚持：
- **永远不要切换池内灯光的 `visible`**，只改 `intensity = 0` / 位置 / 颜色；
- 加载阶段**必须在遮罩隐藏前真实 `render` 一帧**完成 Metal 管线预热；
- 新增灯具组只需在 Blender + `make sync-yard` 注册到 `extraLights`，自动复用灯光池，不要再 `scene.add` 新光源。

## 2. 选择性投射阴影与远距室内剔除

- **`NO_CAST_SHADOW`**（`yard-scene.ts`）：草叶、松树皮、花丛、水体、透明玻璃、室内杂物与合并组跳过 `castShadow`（保留 `receiveShadow = true`），避免把几十万小碎面反复画进阴影图。
- **`INTERIOR_ONLY`**（`yard-scene.ts`）：当不在室内预设且相机距 `buildingCenter` ≥ 18 m 时，隐藏阁楼书本/杂物/家具、2F 室内、书架、椅子、桌腿和 `P2S_Glass`。
  - ⚠️ **切勿把 `Interior_1F_Merged` 加进 `INTERIOR_ONLY`**：这个合并组包含朝南外立面的 `Rear_Wall_1F`、`Rear_Door_*` 与 `Rear_Window_*`，在室外隐藏它会导致房子背面破洞。
- **太阳阴影节流**：太阳方向角变化 ≤ 0.25° 不重绘阴影图；用户拖拽视角或身处 `interior: true` 预设时挂起 `sunShadowPending`，回到室外或松手后再刷。

## 3. 程序化环境与水体（`yard-environment.ts` / `yard-waterfall.ts`）

- **哑光材质用 `MeshLambertMaterial`**：地形、树干、松冠、岩石、1,600 丛草、石阶与步道均无金属高光，使用 `MeshLambertMaterial` 替代 `MeshStandardMaterial` 可显著降低片元着色与阴影采样开销。
- **地形分辨率保持 `200×200`**：比早期的 `320×320` 少了 125K 三角面；但**不能再粗到 `144×144` 以下**，否则 `z = -112..-94` 瀑布峡谷会变窄并把落水潭埋进地形。
- **实例化静态/动态重复件**：11 块石阶踏步合并为 1 个 `InstancedMesh`；瀑布 64 个水花气泡合并为 1 个 `InstancedMesh`（避免 64 个独立材质与 64 次 draw call）。
- **水体按段裁剪与 `noRiver` 预设**：
  - `riverSpheres` 把溪流按 30 m 分段做视锥裁剪，同时 `yard` / `pond` / `garden` / `top` / `lamp` / `entry` / `gate` / `rearDoor` 预设显式标了 `noRiver: true`。
  - 画面不可见、减少动态效果开启或当前视角看不到河道/瀑布时，主循环完全不推进水体动画、不设 `dirty = true`，空闲渲染次数降为 0。

## 4. 渲染器与 CSS 合成器规则

- `WebGLRenderer` 使用 `alpha: false`、`powerPreference: 'high-performance'`，DPR 上限锁定 `Math.min(devicePixelRatio, 1.5)`（在 2× Retina 屏上减少 44% 像素填充，观感几乎无损）。
- **禁止给面板内子按钮叠 `backdrop-filter`**（`yard.module.css`）：父容器 `.settings` 与 `.viewbar` 已经对 WebGL 画布做过一次高斯模糊，子元素 `.lampControl` / `.viewbar .pill` 再写 `backdrop-filter` 会在每次 WebGL 重绘时额外增加约 20 次合成器模糊 pass。
- **两段式点击射线检测**（`clickLamp()`）：先测小集合 `interactiveObjects`（灯具、空调），命中后再做整模遮挡检测，避免每次空点画布遍历全模型三角面。

## 5. 更新模型与性能回归检查清单

1. 在 `../yabai_home` 保存 `yard.blend` 并导出轻量 GLB：
   ```bash
   python3 ../yabai_home/tools/export_web.py
   ```
   检查 `../yabai_home/exports/yard-web.report.json` 确认 `source_unchanged: true`、体积与 `node_primitives` / `double_sided_primitives` 无异常暴涨。
2. 同步资产清单与上传带 hash 的 GLB：
   ```bash
   make sync-yard
   ```
3. 构建并运行真实 GLB 回归测试（所有控制面 API 均 mock，不触碰真实设备）：
   ```bash
   NEXT_PUBLIC_YARD_API=https://api.renhanquan.com pnpm build
   pnpm test:yard
   ```
4. **必须用浏览器实际打开 `/home/` 验一眼**（`yard-scene.ts` 顶部有 `@ts-nocheck`，`tsc` 不会拦截该文件内的运行时错误）：
   - 确认加载遮罩正常消失、无 console 报错；
   - 切到「阁楼」确认书架玻璃透明、书本可见；
   - 切到「瀑布」确认落水潭与水花正常、未被地形遮挡；
   - 连续点击多组灯具确认零卡顿且 `canvas.dataset.shaderPrograms` 保持恒定。
5. 发布静态站：
   ```bash
   ./scripts/deploy.sh
   ```
