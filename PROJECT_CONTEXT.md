# 项目上下文：浮空石阶 · 空间解谜微信小游戏

## 1. 已敲定方向与技术栈
- **目标平台**：微信小游戏（纯广告变现 IAA：激励视频看单步提示/跳关，重置免费），兼顾浏览器局域网直连试玩。
- **核心玩法节奏**：
  - **前期章节（第一章 · 浮空石阶，已完成 10 关）**：2.5D 纪念碑谷风立体画块旋转（高低差、阶梯、立体立交桥、金色开关、成对联动浮岛、$3\times3 \to 4\times4$ 立体迷城）+ 步数三星评价 + 本地存档。
  - **后期章节规划（第二章 · 机关星盘，已有 3 关原型 `ring-scroll-demo.html`）**：同心圆画盘单指旋转与齿轮联动，作为高难度进阶章节。
- **技术栈**：原生 ES Modules JS + 纯 HTML5 Canvas 2D（零 DOM/CSS HUD 依赖，逻辑与渲染彻底解耦）。

## 2. 规范微信小游戏目录结构
```
├── game.json                     # 微信小游戏竖屏配置
├── project.config.json           # 微信开发者工具工程配置（ES6 原生支持）
├── game.js                       # 微信小游戏主入口
├── play.html                     # 浏览器/局域网试玩入口（复用同一套 src/）
├── index.html                    # 局域网试玩导航页
├── src/
│   ├── platform/adapter.js       # wx API 与浏览器 API 适配层（Canvas/触控/震动/存档/激励广告钩子）
│   ├── data/levels.js            # 第一章 10 个递进关卡与三星步数阈值
│   ├── core/isoEngine.js         # 纯逻辑引擎（旋转、联动组、高度+方向+开关连通校验、星级计算）
│   ├── core/solver.js            # 单步提示与离线验关求解器
│   ├── audio/sound.js            # Web Audio 合成音效（旋转/联动共鸣/开关/提示/通关）
│   ├── render/isoRenderer.js     # 纯 Canvas 2.5D 立体建筑渲染器
│   ├── render/hudRenderer.js     # 纯 Canvas 磨砂三星 HUD、选关面板与通关弹窗
│   └── main.js                   # 主控制器与主循环
└── tools/
    └── verify_levels.mjs         # Node.js 离线验关脚本
```

## 3. 下一步建议
1. 用微信开发者工具（小游戏模式）直接导入 `/Users/mac/code/game` 真机扫码测试。
2. 在 `src/platform/adapter.js` 的 `showRewardedHintAd` 中填入微信激励视频 `adUnitId`。
3. 将 `ring-scroll-demo.html` 拆入 `src/chapters/ring/` 作为第二章高难模式。
