# Codex 接入指令

阅读 README.md 与现有项目 AGENTS.md、UI-COLOR-SPEC.md，保留当前布局、主题和功能。将已批准的小猫文件夹 Logo 的 SVG、favicon、Web 图标与 loader 按 README 中的路径接入。不要重绘或把参考图当作实际 Logo，不要引入新依赖，不要修改全局品牌色 #FAB283，不要添加无意义的固定加载延迟。先检查现有应用图标和加载组件，再写测试：导航栏标志可见、favicon 返回 200、加载结束即卸载、减少动态效果时静态显示。运行项目现有 lint/typecheck/test/build，记录真实输出；未通过不得宣称完成。
