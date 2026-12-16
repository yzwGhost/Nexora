# Nexora V1.0 — Dark Mode 配色与 Design Tokens 工程规范

> 文档版本：1.3 · 2026-12-16
> 状态：配色实施补充规范；适用于 Codex、Qwen Code、OpenCode
> 建议保存路径：`docs/engineering/UI-COLOR-SPEC.md`
> 对应任务：T05（全局深色设计系统）、T06（头像菜单），以及后续文件、编辑器、素材库和知识库任务。

## 1. 目标与约束

Nexora 是 Web 端个人数字工作空间。统一采用 OpenCode-inspired 深色设计语言：近黑背景、暖蜜桃橙强调色、中性灰层级、少量低饱和辅助色。本文是 Nexora 自身配色规范，不是 OpenCode 官方主题的完整复刻。核心色值沿用已批准方案，其余色值为 Nexora 扩展定义。

- 仅 Dark Mode；禁止 Light Mode、主题切换按钮、跟随系统切换。系统为浅色时仍保持深色。应用壳设置 `color-scheme: dark`。
- 配色使用语义化 CSS 变量；组件禁止任意硬编码颜色（原图、文件实际内容、第三方图表数据颜色不属于 UI 主题色）。
- 主色只用于关键动作、活动导航、焦点和必要强调；避免大面积橙色背景、渐变、霓虹、玻璃拟态、重阴影。
- 不改变既有功能、数据库、API、技术架构和最终批准布局；以 `docs/superpowers/specs/` 中的正式规格和 `nexora-approved-ui.png` 为布局基准。
- 顶部导航全宽、56px 高、内边距 24px；桌面主内容左右留白 350px；目录树在内容区域内，非全局左侧导航；存储用量仅在头像菜单呈现。本文不改变既有响应式断点和悬停行为。
- 正常正文与可读控件文本满足 WCAG AA（普通文字至少 4.5:1，大文字至少 3:1）；识别控件/状态所必需的非文字视觉信息至少 3:1。颜色不是状态的唯一表达方式。

## 2. 色彩分配

设计参考比例（不是像素级验收指标）：页面背景约 60%，容器约 25%，文字/中性色约 7%，品牌强调约 5%，辅助及语义色约 3%。优先用空间、文字层级、分隔线组织信息，不靠大量彩色卡片。

## 3. 全量颜色令牌

下列为唯一原始色值表。每个 Token 名均以 `--` 开头，与第 4 节 CSS 对应。

### 3.1 品牌色 Brand

| CSS Token | 值 | 用途 |
|---|---|---|
| `--primary` | `#FAB283` | 主按钮、活动 Tab、链接、品牌标记 |
| `--primary-hover` | `#FFC49E` | 主按钮悬停 |
| `--primary-active` | `#E49B70` | 主按钮按下 |
| `--primary-subtle` | `#2B211B` | 活动导航、选中项弱背景 |
| `--primary-foreground` | `#141414` | 品牌色实底上的文字和图标 |


### 3.2 背景与容器 Surface

| CSS Token | 值 | 用途 |
|---|---|---|
| `--background` | `#0A0A0A` | 全局页面背景、主体外侧留白 |
| `--surface` | `#141414` | 顶部导航、内容容器、普通面板 |
| `--surface-elevated` | `#191919` | 浮动面板、弹窗 |
| `--surface-hover` | `#1C1C1C` | 普通行、按钮悬停 |
| `--surface-active` | `#242424` | 非品牌操作按下/普通选中 |
| `--surface-overlay` | `#292929` | 浮层内次级区域、下拉菜单高层背景 |


### 3.3 文字 Typography

| CSS Token | 值 | 用途 |
|---|---|---|
| `--text-primary` | `#EEEEEE` | 标题、正文、文件名 |
| `--text-secondary` | `#A0A0A0` | 元数据、说明、浮层辅助正文 |
| `--text-muted` | `#808080` | 低层级辅助信息；受背景对比度限制 |
| `--text-disabled` | `#555555` | 仅真实禁用控件 |
| `--text-inverse` | `#141414` | 亮色实底上的文字 |
| `--text-link` | `#FAB283` | 正文链接与可操作文字 |


### 3.4 边框 Border

| CSS Token | 值 | 用途 |
|---|---|---|
| `--border-subtle` | `#202020` | 纯装饰弱分隔线 |
| `--border-default` | `#2C2C2C` | 普通容器、行分隔线 |
| `--border-strong` | `#404040` | 强调层级的装饰边框 |
| `--border-focus` | `#FAB283` | 键盘焦点环与焦点边框 |


### 3.5 功能状态 Semantic

| CSS Token | 值 | 用途 |
|---|---|---|
| `--success` | `#7FD88F` | 已保存、已同步、上传成功 |
| `--success-background` | `#182A1E` | 成功状态弱背景 |
| `--warning` | `#F5A742` | 容量预警、冲突提醒 |
| `--warning-background` | `#302518` | 警告状态弱背景 |
| `--error` | `#E06C75` | 失败、错误、危险操作 |
| `--error-background` | `#301C20` | 错误状态弱背景 |
| `--info` | `#56B6C2` | 同步中、上传中、信息提示 |
| `--info-background` | `#17292D` | 信息状态弱背景 |
| `--accent` | `#9D7CD8` | 次要强调、特殊功能 |
| `--accent-background` | `#261E35` | 次要强调弱背景 |
| `--neutral` | `#A0A0A0` | 等待、普通状态 |
| `--neutral-background` | `#222222` | 普通状态弱背景 |


### 3.6 文件类型 File Types

| CSS Token | 值 | 用途 |
|---|---|---|
| `--file-folder` | `#FAB283` | 文件夹 |
| `--file-markdown` | `#9D7CD8` | Markdown |
| `--file-image` | `#7FD88F` | 图片 |
| `--file-pdf` | `#E06C75` | PDF |
| `--file-word` | `#7AA2F7` | Word |
| `--file-excel` | `#73B89A` | Excel |
| `--file-video` | `#C099FF` | 视频 |
| `--file-audio` | `#56B6C2` | 音频 |
| `--file-archive` | `#E5C07B` | 压缩包 |
| `--file-code` | `#61AFEF` | 代码文件 |
| `--file-json` | `#D8C084` | JSON |
| `--file-unknown` | `#808080` | 未知类型或通用文件 |


### 3.7 代码高亮 Syntax

| CSS Token | 值 | 用途 |
|---|---|---|
| `--syntax-keyword` | `#9D7CD8` | 关键字 |
| `--syntax-string` | `#7FD88F` | 字符串 |
| `--syntax-function` | `#FAB283` | 函数 |
| `--syntax-number` | `#D19A66` | 数字 |
| `--syntax-property` | `#56B6C2` | 属性 |
| `--syntax-boolean` | `#E5C07B` | 布尔值 |
| `--syntax-comment` | `#808080` | 注释；代码背景固定为 surface |
| `--syntax-variable` | `#EEEEEE` | 变量 |
| `--syntax-operator` | `#A0A0A0` | 运算符 |


### 3.8 交互 Interaction

| CSS Token | 值 | 用途 |
|---|---|---|
| `--selection-background` | `#2B211B` | 文件与文本选中弱背景 |
| `--selection-foreground` | `#FAB283` | 选中项文字/选中文本 |
| `--scrollbar-track` | `transparent` | 滚动条轨道 |
| `--scrollbar-thumb` | `#333333` | 滚动条滑块 |
| `--scrollbar-thumb-hover` | `#484848` | 滚动条滑块悬停 |
| `--overlay` | `rgba(0, 0, 0, 0.65)` | 模态遮罩 |


## 4. 可直接使用的 CSS

将以下定义合并到现有 `src/app/globals.css`（如项目已有集中式 token 文件，可保留该文件并由 globals.css 引入）。不要创建第二套冲突的 `:root` / `.dark` 配色，也不要覆盖 Tailwind 既有导入。

```css
:root {
  color-scheme: dark;

  /* 品牌色 Brand */
  --primary: #FAB283;
  --primary-hover: #FFC49E;
  --primary-active: #E49B70;
  --primary-subtle: #2B211B;
  --primary-foreground: #141414;

  /* 背景与容器 Surface */
  --background: #0A0A0A;
  --surface: #141414;
  --surface-elevated: #191919;
  --surface-hover: #1C1C1C;
  --surface-active: #242424;
  --surface-overlay: #292929;

  /* 文字 Typography */
  --text-primary: #EEEEEE;
  --text-secondary: #A0A0A0;
  --text-muted: #808080;
  --text-disabled: #555555;
  --text-inverse: #141414;
  --text-link: #FAB283;

  /* 边框 Border */
  --border-subtle: #202020;
  --border-default: #2C2C2C;
  --border-strong: #404040;
  --border-focus: #FAB283;

  /* 功能状态 Semantic */
  --success: #7FD88F;
  --success-background: #182A1E;
  --warning: #F5A742;
  --warning-background: #302518;
  --error: #E06C75;
  --error-background: #301C20;
  --info: #56B6C2;
  --info-background: #17292D;
  --accent: #9D7CD8;
  --accent-background: #261E35;
  --neutral: #A0A0A0;
  --neutral-background: #222222;

  /* 文件类型 File Types */
  --file-folder: #FAB283;
  --file-markdown: #9D7CD8;
  --file-image: #7FD88F;
  --file-pdf: #E06C75;
  --file-word: #7AA2F7;
  --file-excel: #73B89A;
  --file-video: #C099FF;
  --file-audio: #56B6C2;
  --file-archive: #E5C07B;
  --file-code: #61AFEF;
  --file-json: #D8C084;
  --file-unknown: #808080;

  /* 代码高亮 Syntax */
  --syntax-keyword: #9D7CD8;
  --syntax-string: #7FD88F;
  --syntax-function: #FAB283;
  --syntax-number: #D19A66;
  --syntax-property: #56B6C2;
  --syntax-boolean: #E5C07B;
  --syntax-comment: #808080;
  --syntax-variable: #EEEEEE;
  --syntax-operator: #A0A0A0;

  /* 交互 Interaction */
  --selection-background: #2B211B;
  --selection-foreground: #FAB283;
  --scrollbar-track: transparent;
  --scrollbar-thumb: #333333;
  --scrollbar-thumb-hover: #484848;
  --overlay: rgba(0, 0, 0, 0.65);

  /* Accessible aliases — not replacement palette values */
  --text-muted-on-elevated: var(--text-secondary);
  --border-control: var(--text-muted);
  --border-control-on-elevated: var(--text-secondary);
}
```

基础应用规则（保留已有 reset、字体与布局）：

```css
html {
  color-scheme: dark;
  background: var(--background);
  color: var(--text-primary);
}
body {
  background: var(--background);
  color: var(--text-primary);
}
::selection {
  background: var(--selection-background);
  color: var(--selection-foreground);
}
:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 2px;
}
```

原始令牌保留第 3 节全部颜色。末尾三个 alias 是为满足对比度新增的使用别名，不是新增品牌色。不得把所有弱边框统一提亮，也不得为通过测试改变主色。键盘焦点环应避免被 overflow 裁切，主色实底按钮需与邻接背景形成清晰的外部焦点轮廓。

## 5. Tailwind CSS 与 shadcn/ui 接入契约

首先检查现有 `package.json`、CSS 入口、Tailwind 版本及 `components.json`。沿用项目已安装的版本与变量格式；禁止为了配色而升级依赖或重新初始化 shadcn/ui。

| shadcn / Tailwind 语义名 | Nexora 值（CSS 引用） |
|---|---|
| background | `var(--background)` |
| foreground | `var(--text-primary)` |
| card / card-foreground | `var(--surface)` / `var(--text-primary)` |
| popover / popover-foreground | `var(--surface-elevated)` / `var(--text-primary)` |
| primary / primary-foreground | `var(--primary)` / `var(--primary-foreground)` |
| secondary / secondary-foreground | `var(--surface-hover)` / `var(--text-primary)` |
| muted / muted-foreground | `var(--surface-hover)` / `var(--text-secondary)` |
| accent / accent-foreground | `var(--primary-subtle)` / `var(--selection-foreground)` |
| destructive / destructive-foreground | `var(--error)` / `var(--text-inverse)` |
| border / input / ring | `var(--border-default)` / `var(--border-control)` / `var(--border-focus)` |

注意：本项目 `--accent` 原始令牌表示紫色，shadcn 的 accent 则表示菜单等交互背景。二者不得直接同名覆盖。保留原始 `--accent`，使用 Tailwind 语义映射将 `accent` utility 指向 `--primary-subtle`；如果当前版本配置需要独立变量，使用 `--ui-accent` / `--ui-accent-foreground`。

Tailwind v4 采用 `@theme inline` 语义映射（示例，按现有配置补充）：

```css
@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--text-primary);
  --color-card: var(--surface);
  --color-card-foreground: var(--text-primary);
  --color-popover: var(--surface-elevated);
  --color-popover-foreground: var(--text-primary);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--surface-hover);
  --color-secondary-foreground: var(--text-primary);
  --color-muted: var(--surface-hover);
  --color-muted-foreground: var(--text-secondary);
  --color-accent: var(--primary-subtle);
  --color-accent-foreground: var(--selection-foreground);
  --color-destructive: var(--error);
  --color-destructive-foreground: var(--text-inverse);
  --color-border: var(--border-default);
  --color-input: var(--border-control);
  --color-ring: var(--border-focus);
}
```

Tailwind v3 则在现有 config 的 `theme.extend.colors` 中按表映射。若旧配置使用 `hsl(var(--...))`，须调整为直接 `var(--...)` 或保持原有 HSL 通道表示并建立别名；禁止把 HEX 塞进 `hsl()`，禁止递归引用（如 `--primary: var(--primary)`）。HEX 变量的透明度修饰器应验证生成的 CSS 有效性；优先使用明确的弱背景 token。通过真实 computed style 确认 shadcn 按钮、菜单、输入框、Dialog 与 Toast 实际应用正确颜色。

## 6. 组件与状态规则

| 组件 | 默认状态 | 悬停 / 激活 / 特殊状态 |
|---|---|---|
| 页面外侧留白 | background | 保持一致，不加渐变 |
| 顶部通栏 | surface、border-default | Tab：text-secondary → primary，活动下划线 primary |
| 主按钮 | primary / primary-foreground | primary-hover → primary-active；disabled 使用 surface-active + text-disabled |
| 次级按钮 | surface / text-primary，必要边界 border-control | surface-hover → surface-active |
| 文字按钮 | 透明 / text-secondary | surface-hover / text-primary |
| 输入框、搜索框 | surface / text-primary | border-control；focus 使用 border-focus；placeholder 使用对比度合格的辅助文字 |
| 目录树 | surface / text-primary | hover surface-hover；selected primary-subtle / primary |
| 文件列表 | surface，border-subtle 或 border-default | hover surface-hover；selected selection-background / selection-foreground |
| 文件图标 | 对应 file-* | 保持图标类型可辨；文件名默认 text-primary |
| 头像 | primary-subtle / primary | hover 展开下拉菜单，不改变全局布局 |
| 头像下拉菜单 | surface-elevated / text-primary | 次级文字 text-secondary；菜单项 hover surface-hover；当前状态有文本标识 |
| 存储进度条 | surface-overlay 轨道 | 正常 primary；预警 warning；阻止上传 error；并显示实际用量和状态文案 |
| 详情浮层 | surface-elevated，border-default | 按需打开；不常驻，不占用全局空间 |
| 弹窗 | surface-elevated + overlay | 取消使用次级按钮；危险确认使用 error 与 text-inverse |
| Toast / Alert | 对应语义弱背景 + 语义前景 | success、warning、error、info 均配图标与文字 |
| Markdown 正文 | surface / text-primary | 链接 text-link（正文链接保留下划线）；引用块可用 border-strong 与 text-secondary |
| Markdown 代码块 | surface（代码区） | syntax-*，注释保持可读；不让卡片底色覆盖代码区背景 |
| 图片、视频、PDF | 媒体原始色彩 | 只给控件和外围容器应用主题；禁止对媒体整体反色 |
| 滚动条 | scrollbar-track / scrollbar-thumb | scrollbar-thumb-hover；保留浏览器可用性和可操作性 |

上传、删除、同步、版本冲突、额度预警均使用真实业务状态驱动颜色，不得用占位假数据实现视觉上的“完成”。具体容量阈值沿用原计划；配色文件不调整阈值。文件类型色只用于图标/标签，不使正文链接、文件名全部彩色化。

## 7. 无障碍对比度及使用限制

以下是根据 sRGB 相对亮度公式计算的色值对比度（保留两位小数），不是浏览器或页面级无障碍测试结果。

| 前景 | 背景 | 对比度 | 规则 |
|---|---|---:|---|
| #EEEEEE | #141414 | 15.88:1 | 普通正文通过 |
| #A0A0A0 | #141414 | 7.04:1 | 次级文字通过 |
| #808080 | #141414 | 4.66:1 | 普通辅助文字通过 |
| #808080 | #191919 | 4.45:1 | 普通文字不通过 |
| #808080 | #292929 | 3.68:1 | 普通文字不通过 |
| #141414 | #FAB283 | 10.32:1 | 主按钮文字通过 |
| #FAB283 | #2B211B | 8.80:1 | 选中态文字通过 |
| #7FD88F | #182A1E | 8.73:1 | 成功提示通过 |
| #F5A742 | #302518 | 7.47:1 | 警告提示通过 |
| #E06C75 | #301C20 | 5.01:1 | 错误提示通过 |
| #56B6C2 | #17292D | 6.37:1 | 信息提示通过 |
| #9D7CD8 | #261E35 | 4.78:1 | 辅助强调通过 |
| #555555 | #141414 | 2.47:1 | 仅真实禁用态，不能作为普通文字 |
| #404040 | #141414 | 1.78:1 | 装饰边框，不可单独承担控件识别 |

强制修正：不透明的浮层、悬停背景和选中背景上的普通辅助文字使用 `--text-secondary` 或 `--text-muted-on-elevated`，不要把 `--text-muted` 用于未达 4.5:1 的文字组合。需要控件边界来识别输入框、交互状态时使用 `--border-control`，在较亮浮层用 `--border-control-on-elevated`，并检查实际相邻背景。禁用控件必须有真实 `disabled` / 适当的 `aria-disabled` 行为。错误、成功、选中、同步状态同时使用文本、形状或图标。若实际透明度或嵌套背景改变对比度，重新计算最终合成色，必要时提升辅助文字或功能边界而非修改品牌色。

## 8. Codex 实施顺序与 TDD 验收

本文件是原全栈实施计划的配色补充，不独立重启工程，不改变原 T00–T29 顺序。如果 T05 已完成，按现有分支状态做小范围主题修订，保留原有测试与验收编号。

1. 检查 AGENTS.md、正式规格、当前任务、现有 `src/app/globals.css`、组件及 Git 状态；列出当前颜色冲突和拟修改路径。
2. RED：在既有 `tests/e2e/ui/theme.spec.ts` 补充下表中相关具名测试；若需纯函数对比度测试，沿用现有 Vitest 目录惯例。运行并确认失败由待修复行为导致，而不是未安装依赖等环境故障。
3. GREEN：集中定义 token，正确映射 Tailwind/shadcn，迁移顶栏、按钮、目录树、文件行、头像菜单、Markdown 和语义状态中的硬编码颜色。只修改配色及必要无障碍规则，保留原交互和布局。
4. VERIFY：运行原计划命令 `pnpm test:e2e -- tests/e2e/ui/theme.spec.ts`、`pnpm typecheck`、`pnpm lint`，必要时运行 `pnpm test` 和 `pnpm build`。真实项目脚本若不同，使用其已定义的等价命令并记录差异，不得伪造结果。
5. 检查 diff，记录对比度修正、测试结果、未验证项与实际 Git 提交；仅在任务满足原流程的前提下提交相关文件。Qwen 版同步更新进度账本和执行日志。

| 验收项 | 可核查断言 |
|---|---|
| COLOR-01 深色锁定 | Playwright 模拟 `colorScheme: 'light'` 后刷新，HTML computed color-scheme 为 dark；无主题开关。 |
| COLOR-02 变量正确 | 通过 `getComputedStyle` 校验背景 #0A0A0A、容器 #141414、主色 #FAB283、正文 #EEEEEE；接受浏览器等价 RGB 表示。 |
| COLOR-03 按钮交互 | 主按钮默认、hover、active 分别为 primary / primary-hover / primary-active；禁用时不触发动作。 |
| COLOR-04 导航 | 活动 Tab 与文件选中态符合规定；非活动 Tab 不使用品牌实底；键盘 focus-visible 可见。 |
| COLOR-05 浮层 | 头像菜单背景 surface-elevated；容量进度随实际用量状态改变；辅助文字使用合格前景。 |
| COLOR-06 状态 | 成功、警告、失败、同步中与等待有对应语义颜色及非颜色标识。 |
| COLOR-07 编辑器 | 正文、链接、代码高亮遵循 token；图片和 PDF 未被整体 CSS filter 反色。 |
| COLOR-08 对比度 | 对普通文字及必要控件视觉边界进行实际背景对比度检查；透明色按合成结果判断。 |
| COLOR-09 布局回归 | 继续执行原 T05 视口留白、顶栏高度、窄屏溢出、reduced-motion 等断言。 |
| COLOR-10 工程规范 | 改动范围内无未说明的硬编码主题色；不存在冲突 token、无效颜色函数、自引用变量或浅色分支。 |

## 9. 可直接发送给 Codex 的启动指令

```text
请阅读 AGENTS.md、已批准的 Nexora V1.0 产品规格以及 docs/engineering/UI-COLOR-SPEC.md。
本次任务只落实 OpenCode-inspired 深色配色与 Design Tokens，不改变业务功能、技术栈和已批准的布局。
结合当前 Git 状态和原 T05 任务，先核查现有 CSS、Tailwind 版本与 shadcn/ui 映射，然后以 TDD 方式实施。
严格使用文档中的原始色值与语义别名；只保留 Dark Mode。特别注意辅助灰色在浮层上的对比度、shadcn accent 命名冲突以及组件实际 computed style。
完成后运行相关 E2E、单元测试、typecheck 和 lint，汇报真实测试结果、修改的文件、对比度调整及尚未验证的事项。遵守 AGENTS.md 中关于提交、进度记录及费用的要求。
```

## 10. 设计来源与变更记录

- 参考项目：OpenCode 主题源代码，https://github.com/anomalyco/opencode/blob/dev/packages/ui/src/theme/themes/opencode.json 。该链接是设计参考，本文的扩展色值不宣称来自官方原样复制。
- V1.0：保留原配色方案全部色值；补充 3 个无障碍用途别名、组件状态映射、Tailwind/shadcn 集成建议及 10 项配色验收。
- 本文已完成静态色值检查与列示对比度计算；未修改 Nexora 工程交付包、未实际运行 Codex、未进行应用浏览器测试。开发者需在真实工程中验证。
- V1.1（2026-12-16）：已完成 Nexora 全项目 Tailwind CSS v4 + shadcn/ui 落地，第 5 节语义映射已按本规范执行；`pnpm lint`、`pnpm typecheck`、`pnpm test`（38/38）、`pnpm test:e2e`（21 passed）、`pnpm build` 全部通过。
- V1.2（2026-12-16）：按用户要求将桌面主内容左右留白收紧至 100px 以下：`.workspace-content` 使用 `width: calc(100% - 160px)` 固定桌面左右各 80px 留白；视口 ≤1280px 时恢复全宽并使用响应式内边距。
- V1.3（2026-12-16）：按用户要求将桌面主内容左右留白调整为 350px：`.workspace-content` 使用 `width: calc(100% - 700px)`；视口 ≤1280px 时仍恢复全宽并使用响应式内边距。
