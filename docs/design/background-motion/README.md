# Nexora · 背景动效方向提案

> 静态关键帧，基于当前概览页界面制作（1440 × 900）。为便于展示，截图中的指标数字为示意数据，并非真实账号数据。小字为动效标注。

![六个背景动效方向总览](./00-overview-board.png)

| 编号 | 方案 | 画面与动效 | 建议实现 | 建议范围 |
| --- | --- | --- | --- | --- |
| A | 余烬极光 Ember Aurora | 暖橙 / 暗紫的大面积柔光缓慢漂移、呼吸；40–70 秒一轮。 | 纯 CSS 径向渐变 + transform 动画 | 全站，极低干扰 |
| B | 蓝图呼吸 Blueprint Breath | 极淡点阵上，一道柔光斜向扫过；18–25 秒一次，4–6 秒扫完。 | CSS 点阵 + mask + 扫光 | 全站，工程感 |
| C | 知识星图 Living Constellation | 微光节点缓慢漂浮，偶尔连成细线；可留作真实文档关系图。 | SVG / Canvas；建议只在概览与登录页 | 最有产品个性 |
| D | 柔光跟随 Cursor Aura | 暖色光斑缓动跟随鼠标，点阵只在光里显影，点击有涟漪。 | 原生 JS + CSS；仅 fine pointer 设备 | 桌面端附加层 |
| E | 事件呼吸 Activity Pulse | 保存 / 上传成功后，从右上角扩散一圈暖光，0.6–1.2 秒后归寂。 | 事件驱动 + CSS / SVG 动画 | 操作反馈层 |
| F | 流光等高线 Flowing Contours | 页底 1px 等高线，少量亮点沿曲线游走。 | SVG 路径 + CSS 动画 | 页底 / 登录页，极低干扰 |

## 单张设计图

- [A · 余烬极光](./a-ember-aurora.png)
- [B · 蓝图呼吸](./b-blueprint-breath.png)
- [C · 知识星图](./c-living-constellation.png)
- [D · 柔光跟随](./d-cursor-aura.png)
- [E · 事件呼吸](./e-activity-pulse.png)
- [F · 流光等高线](./f-flowing-contours.png)

## 建议

首试 **A 余烬极光 + D 柔光跟随（仅桌面端）**：A 负责静止时的高级感，D 负责鼠标移动时的生命力。

## 实施时的统一约束

- 仅使用现有 token 的低透明度版本，背景层在内容之后，`pointer-events: none`、`aria-hidden="true"`。
- 只动画 `transform` / `opacity`；长时间循环要慢，避免闪烁。页面不可见时暂停，窄屏降级或关闭。
- `prefers-reduced-motion: reduce` 时停在静态渐变 / 静态线稿。
- C / E 属于增强层，建议只在概览、登录页或操作反馈时出现，避免在编辑器与预览正文后持续运动。
- 已按推荐实现 A 余烬极光 + D 柔光跟随：`components/ambient-background.tsx`、`app/ambient.css`，挂载于根布局；D 只在 fine pointer 且允许动效时启用。后续调整：D 只在指针位于页面可见背景（不在卡片 / 控件 / 面板）时出现；跟随使用弹簧缓动、较慢的余晖拖尾与轻微呼吸。
