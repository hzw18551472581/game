# 《视界几何 3D》V2 开发交接文档（换设备续作指南）

- **最后更新**：2026-12-05
- **项目路径**：`/Users/mac/code/game`
- **Git 分支**：`feature/version2`（`feature/version1` 保留旧版纯 Canvas 2D 基线）
- **当前状态**：第 1 关、第 2 关全三档（简单 / 普通 / 困难）真 3D 场景、柔和动态光影、小巫师建模与流畅跑动动画、通关城堡合拢复原均已完成并实机验证通过。

> **换设备前提醒**：当前工作区有以下未提交改动，切换设备前请先在当前机器执行 `git add` + `git commit` + `git push origin feature/version2`：
> - 修改：`geo3d.html`、`play.html`、`project.config.json`、`src/geo3d/geoEngine.js`、`src/geo3d/geoMain.js`、`src/geo3d/geoRenderer.js`、`src/platform/adapter.js`、`subpackages/levels/geoLevels.js`
> - 新增：`src/geo3d/geoThreeScene.js`、`HANDOFF_VERSION2.md`

---

## 1. 必须严格遵守的设计红线与用户偏好（新会话首读！）

> **2026-12-09 用户最新要求**：关卡设计只做困难模式。第 7 关及后续设计、预览和验收均以困难模式为准，不再制作简单、普通方案。下文三档关卡数据保留为历史记录。

1. **逐关渲染图前置确认**：每一关开发前必须先给出设计与困难模式渲染方案图由用户确认，再编写代码落地。
2. **绝不降低解谜难度 / 绝不剧透**：
   - **不要开局拆开演出**：进关直接处于谜题态，不要先展示完整城堡再拆开。
   - **不要视错觉拼合提醒**：旋转视角到光学对齐角度时，**不要**出现金色光环、星点微光或差异化提示音（保持中性旋转音效，不剧透哪个角度能过桥）。
   - **保持严格跨关难度递增**：每一关的困难模式必须高于上一关困难模式，且所有关键机关必须通过消融测试（移除任意机关均无解）。
3. **微信小游戏真机与 DevTools 双端零报错**：
   - 保持“主屏单 WebGL Canvas + 离屏 2D 背景/HUD 纹理叠加合成”方案，兼容微信开发者工具冻结 `HTMLDocument` 与 `pkgLevels` 分包规范。
   - 保持 `.md` 文档在 `project.config.json` 的 `packOptions.ignore` 中，不计入上传包体。

---

## 2. 本次对话已完成的核心能力清单

### 2.1 真 3D 关卡与难度递进（`subpackages/levels/geoLevels.js`、`src/geo3d/geoThreeScene.js`）
- **第 1 关 · 视界初启（3D 定制三档已完成）**：
  - 简单（`3` 步）/ 普通（`5` 步）/ 困难（`8` 步），全机关消融通过。
- **第 2 关 · 方塔回环（3D 定制三档已完成，设计方案已确认并落地）**：
  - 核心地标：**四方浅碧色水镜中庭 + 彭罗斯折返石阶 + 方塔青蓝旋涡发光传送拱门 + 紫顶角楼 + 单/双层金星钟楼**。
  - 跨关严格递增（均无法单视角逃课，全 10 项消融均为 `false`）：
    - 简单（`5` 步）：单滑块 `s1` + `315°/135°` 双视角连续错位回环。
    - 普通（`7` 步）：滑块 `s1` + 90° 转桥 `pv1` + 成对发光传送拱门 `p1` + `45°/135°` 双视角回环。
    - 困难（`10` 步）：双滑块 `s1/s2` + 木栅栏 `f1` + 转桥 `pv1` + 传送拱门 `p1` + 二层金色开关 `sw1` 显形桥 + `315°/135°` 双视角 + 断阶迷惑分支。
  - `elevateLevelDifficulty` 对 `level.id === 1 || level.id === 2` 跳过随机悬浮干扰块，确保 3D 构图与概念图一致。
- **第 7 关 · 逆重回廊（仅新增困难版）**：
  - 西升降台与东升降台、星亭接桥反向联动；旋转石阶、踩石印开门，并通过四向错位回廊折返。
  - 网页正式入口：`play.html?level=7&diff=hard`，无需额外打开 Three.js 预览参数。
- **通用数据驱动 3D 装配引擎（`buildGenericLevelVariant`）**：
  - 支持任意关卡按 `world.blocks` 自动装配 3D 建筑 + `boxGeoCache` 几何复用 + `Box3` 自动取景，便于后续关卡开发与 `?three=1` 预览。

### 2.2 纪念碑谷晨曦柔美画风与动态流转柔影（`geoThreeScene.js`、`geoRenderer.js`）
- **天空与云海（`geoRenderer.js`）**：
  - 第 1 阶段采用柔和晨曦渐变天空（`#84c2ea → #bfe2f5 → #f8e6d4 → #fff7ea`）、径向羽化暖阳、渐隐薄雾远景城堡剪影。
  - 移除底部生硬灰褐横条，改为**多层羽毛状奶油暖雾云海**（随视角轻微视差飘动）。
- **动态流转柔和阴影（`geoThreeScene.js`）**：
  - 避开 Three.js r147 中 `PCFSoftShadowMap` 忽略 `shadow.radius` 导致阴影生硬的坑，改用 **`THREE.PCFShadowMap`**（`1024×1024`、`shadow.radius = 7.2`、`normalBias = 0.032`）。
  - 新增 `syncSunToCamera(center3D, yaw)`，将主光锚定右上天空暖阳方向（`yaw - 1.05 rad`），旋转城堡时阴影与明暗面实时流转扫过水镜池、阶梯与方塔，且四个角度都不发黑。
  - 减弱静态贴图边缘暗晕（`paintSoftEdgeAO` × `0.42`），由实时柔影主导立体层次。
- **材质、圆角与氛围（`geoThreeScene.js`）**：
  - `PMREMGenerator` 晨曦环境漫反射 + `ACESFilmicToneMapping`（`toneMappingExposure = 0.86`）+ `HemisphereLight(0xfff4e2, 0xb89cb0, 0.50)`。
  - 贴图升级：温润奶油石膏 `texCream`/`texCreamTop`、奶润浅碧玉大理石 `texMint`、暖陶砖 `texTerra`、平瓦横纹紫灰顶 `texSlate`、澄澈水镜 `texWater`、拱形青蓝旋涡光幕 `texPortalSwirl`（极细腻微凹凸 `bumpScale: 0.004~0.008`）。
  - 柔圆倒角 `createBeveledBoxGeo`（`bevelSegments: 3`，薄至 `0.042` 的石阶/台沿均带圆角）；在 `computeAutoFraming` 之后追加底座 3D 柔云团，不影响相机取景。

### 2.3 小巫师 3D 建模重塑与丝滑跑动动画（`geoThreeScene.js`、`geoEngine.js`）
- **角色模型重塑（`createWizard`）**：
  - `createTaperedCurvedCone`（沿空间 `CatmullRomCurve3` 生成变径弯锥，已修正外向法线绕序 + `DoubleSide`）打造弯垂蓝尖帽 + 饱满黄绒球 + 金黄帽带 + `LatheGeometry` 弧面宽帽檐。
  - `LatheGeometry` A 字钟形小白斗篷 + 左右独立肩关节宽袖小肉手 + 左右独立髋关节圆润小棕靴 + 厚实红围脖 + **双段柔性 S 形飘逸红围巾尾**（`1.16×` 比例）。
- **丝滑连续跑动（`geoEngine.js` + `syncWorldToMeshes`）**：
  - 消除 `geoEngine.js` 每格结束停顿 `1` 帧的卡顿（`overflowT` 无缝衔接下一格），加入起步加速、中段匀速、末格减速，普通停步改为轻柔落步回弹（`jumpPeak = 7`）。
  - `wizAnim` 连续动画状态：平滑启停混合 `runBlend`、最短弧平滑转向（消除 90° 瞬转）、左右脚交替迈步 + 反向摆臂、跑动前倾与俏皮摇摆、体积守恒卡通挤压拉伸、弯帽延迟弹跳、双段围巾顺风行波飘动、爬梯倾身及传送门旋涡缩放跃迁。

### 2.4 通关城堡合拢复原与底部 360° 赏塔结算卡（`geoThreeScene.js`、`geoRenderer.js`、`geoMain.js`）
- **通关合拢复原**：
  - 抵达终点金星后，延长庆祝演出至 `2.65s`，镜头按最短弧平滑转回 `225°` 展示视角并复位缩放/平移。
  - 第 1、2 关所有三档的浮岛（`midIslandGrp`）与金星主塔（`hero.heroGrp`）按精确 3D 偏移量三次方缓动合拢，拼接成设计图中的完整童话城堡；小巫师与礼花随主塔平稳落位，相机中心与视口同步平滑过渡至合体后的最佳居中构图。
- **底部轻量结算卡 + 360° 自由赏塔**：
  - 移除全屏压暗与居中遮挡弹窗，改为底部紧凑奶白磨砂结算卡（同步隐藏旋转键与缩放条），并将复原后的城堡轻柔上移至屏幕中上方明亮展示区。
  - 卡片上方约 `65%` 画面不拦截交互，支持单指左右拖动 **360° 自由旋转欣赏复原后的城堡**。

### 2.5 触控手势与本地调试能力（`adapter.js`、`geoMain.js`、`play.html`）
- 修复微信小游戏与浏览器双指捏合缩放与双指平移（绑定 `wx.onTouchCancel`、`canvas.style.touchAction = 'none'`、兼容多触点坐标字段、`1 → 2` 指平滑升级、先判双指再判 HUD）。
- URL 快捷调试参数：`?level=2&diff=normal&view=2&three=1`（`diff` 支持 `easy|normal|hard`，`view` 支持 `0..3`）。
- 试玩隐藏快捷键：**连续点击顶部标题胶囊 3 次**可触发内置求解器自动演示通关（便于快速验收通关合拢演出）。

---

## 3. 核心文件与当前分包体积（已通过体检）

| 文件路径 | 职责 | 当前大小 |
| :--- | :--- | :--- |
| `src/geo3d/geoThreeScene.js` | Three.js 3D 城堡、柔影布光、小巫师建模与动画、通关合拢复原 | `126.2 KB` |
| `src/geo3d/geoRenderer.js` | Canvas 2D 天空/云海背景、HUD、底部通关结算卡、2D 兜底渲染 | `137.2 KB` |
| `src/geo3d/geoMain.js` | 主循环、触控/双指缩放平移、视角旋转与通关赏塔控制 | `54.2 KB` |
| `src/geo3d/geoEngine.js` | 空间连通逻辑、连续步进缓动、视错觉求解器与通关计时 | `43.1 KB` |
| `subpackages/levels/geoLevels.js` | 100 关三档难度定义（含第 1、2 关三档精调拓扑） | 分包 `pkgLevels` (`149.9 KB`) |
| `src/platform/adapter.js` | 微信小游戏 / 浏览器双端适配、WebGL + 离屏 2D 合成 | `21.3 KB` |
| `play.html` | 浏览器本地直开试玩入口（含脚本防缓存版本号 `?v=20261205e`） | 仅本地调试 |

- **分包体检最新数据**：主包 `987.0 KB / 4096 KB (24.10%)`，分包 `pkgLevels` `149.9 KB / 4096 KB (3.66%)`，总上传 `1136.9 KB / 20480 KB (5.55%)`，`0` 跨分包静态依赖违规。

---

## 4. 新设备快速恢复工作命令

```bash
# 1. 拉取分支并确认环境
git checkout feature/version2
git pull origin feature/version2

# 2. 启动本地预览服务（浏览器打开 http://localhost:8765/play.html?level=2&diff=normal&view=2）
python3 -m http.server 8765

# 3. 语法与微信小游戏分包体检
node -c src/geo3d/geoThreeScene.js && node -c src/geo3d/geoEngine.js && node -c src/geo3d/geoRenderer.js && node -c src/geo3d/geoMain.js && node tools/auto_subpackage.js
```

---

## 5. 下一步建议（换设备后可直接发给助手）

1. **微信开发者工具真机验证**：导入本目录并用真机扫码，实测第 1、2 关 3D 帧率、柔边动态旋转阴影、小巫师跑动流畅度、双指缩放与通关合拢效果。
2. **推进第 3 关（及第 3~10 关）设计**：在新设备对话中直接发送*「阅读 `HANDOFF_VERSION2.md`，帮我设计第 3 关三档难度与渲染方案图，先让我确认再开发」*，即可无缝衔接当前规范与美学标准。
