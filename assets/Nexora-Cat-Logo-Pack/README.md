# Nexora 小猫文件夹 Logo 工程资源包

依据已批准的“小猫探出橙色文件夹”方案重新手工矢量绘制。不是另一张房屋图标方案。保留文件夹、奶白小猫、笑眼、猫爪、白色 N、三条灵感短线。使用纯色二维路径，无渐变或阴影。原图在 reference/approved-cat-design.png；字标使用 Inter ExtraBold 字形转路径近似原稿，不是原稿字体的精确复刻。

## Web 项目使用

| 文件 | 用途 |
|---|---|
| svg/nexora-mark.svg | 导航栏独立标记，推荐 28–32px |
| svg/nexora-logo-dark.svg | 深色 UI 横版主标志，建议高度 28–36px |
| svg/nexora-logo-light.svg | 浅色文档/宣传材料横版，非应用主题 |
| svg/nexora-logo-mono-white.svg / mono-black.svg | 单色视觉变体（分别用于近黑/白底，含反色填充） |
| png/ | 透明背景标记、字标及应用图标 PNG |
| web/ | favicon SVG/ICO/PNG、PWA 图标及 manifest |
| animation/ | 分层 SVG、纯 CSS 动画 SVG、可本地打开的 HTML 预览 |

推荐将 svg/ 中的标记、深色横版和 animation/nexora-loader.svg 复制到 `public/brand/`；将 web/ 文件复制到 `public/`。Next.js 项目不要同时保留冲突的 app/favicon.ico；使用 Metadata icons 或现有项目的图标入口。仅需要 Web 应用时不必启用 PWA 安装功能；manifest 只是可选资源，不会注册 service worker。

```tsx
<img src="/brand/nexora-logo-dark.svg" alt="Nexora" height={32} />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
```

加载态：
```tsx
<div role="status" aria-live="polite">
  <img src="/brand/nexora-loader.svg" alt="" width={96} height={96} />
  <span>正在打开个人工作空间…</span>
</div>
```

动画循环 2.4 秒：小猫藏于文件夹后 → 探出 → 猫爪出现 → 灵感短线弹出 → 复位。支持 prefers-reduced-motion；真实数据加载完成后立即移除加载组件，不强制等待动画结束。不要用动画模拟虚假的加载百分比。

## 颜色

主色 #FAB283；文件夹背面 #E77E36；奶油辅助 #FFF3E6；猫脸/字母 #FFF9F1；描边 #1F1F1F；提示线 #F5A742；项目背景 #0A0A0A；深色字标 #EEEEEE。辅助色仅限品牌插画，不替换项目全局设计令牌。

## 验收建议

- 16px favicon 使用独立简化版本；导航栏使用完整标志。
- 保持等比缩放，不拉伸、不改色、不加渐变、光晕或立体效果。
- 在暗色顶栏、浏览器标签页、加载态和系统减少动态效果模式进行检查。
- 此包不修改现有 Nexora 项目源码，需由 Codex 接入并执行真实应用测试。
