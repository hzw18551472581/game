# 项目上下文：浮空石阶 · 晨曦轻量版

- 更新日期：2026-12-08。
- 当前开发分支：`feature/version1`，基于 `feature/version2` 的 `ac40260` 实现。
- `feature/version2` 保留精致 Three.js / GLB 版本；本分支使用单上屏 Canvas 2D。
- 当前版本标记：`1.0.0.33`，仅本地开发，尚未上传体验版。

## 产品与技术方向

- 微信小游戏，同时提供浏览器预览；运行时不需要额外资源服务器。
- 保留 V2 的 100 关定义、升降/横移机关、转桥、开关、传送门和九种正交视角。
- 正式入口保持困难模式；浏览器可通过 `?level=1&diff=normal&view=2` 调试。
- 公共模型融合三类元素：微缩房屋（山墙屋顶、窗扇、凹入房间）、梦幻几何（大色块、柔和明暗、细边）、机械装置（木盒、黄铜齿轮、铆钉、双轨）。仍使用 Canvas 绘制。
- “俯瞰”模式展开微缩内景，显示木地板、桌子和书架；保留原有世界状态与触控区域。
- 继续使用现有分章节集星解锁、本地存档、双指缩放/平移、教学和通关结算。
- 关卡分包 `pkgLevels` 按需加载；Three.js、GLB、模型分包及建模素材不参与本分支上传。
- 原生 JS，CommonJS / 浏览器 UMD 双入口，渲染与规则分离。

## 当前入口与核心文件

| 文件 | 用途 |
| --- | --- |
| `game.js`、`src/main.js` | 微信与浏览器启动入口 |
| `play.html`、`geo3d.html` | 本地 Canvas 试玩入口 |
| `src/geo3d/geoMain.js` | 交互、镜头、选关和存档 |
| `src/geo3d/geoEngine.js` | 沿用 V2 空间连通、机关和求解器 |
| `src/geo3d/geoRenderer.js` | 公共 Canvas 积木、角色、主题与 HUD |
| `src/geo3d/geoModelKit.js` | 微缩房屋、几何表面与木质黄铜机关的共用绘制组件 |
| `subpackages/levels/geoLevels.js` | 100 关三档难度定义 |
| `src/platform/adapter.js` | 微信 / 浏览器 Canvas、触控和分包适配 |
| `HANDOFF_VERSION1.md` | 轻量版变更、验证与运行说明 |

## 验证

```sh
node tools/verify_lightweight.js
node tools/auto_subpackage.js
python3 -m http.server 8766 --bind 127.0.0.1
```

浏览器访问 `http://127.0.0.1:8766/play.html`。微信开发者工具导入项目目录，使用小游戏模式。

素材和旧 3D 源码保留供参考，项目目录大小不等于上传包大小。当前按排除规则统计总计约 426 KB；实际编译包大小及真机性能需在微信开发者工具核实。
