export function EditorView() {
  return (
    <section aria-label="Markdown 编辑器" className="panel editor-layout">
      <article className="editor-pane">
        <header className="editor-toolbar">
          <span>未选择文档</span>
          <button className="button" disabled type="button">
            历史版本
          </button>
        </header>
        <div className="editor-empty">
          <span aria-hidden="true">MD</span>
          <h1>Markdown 编辑器</h1>
          <p>创建或打开 Markdown 文件后，可在此专注写作。</p>
        </div>
      </article>
      <article className="editor-pane">
        <header className="editor-toolbar">
          <span>预览</span>
          <kbd>⌘ /</kbd>
        </header>
        <div className="preview-empty">
          <h2>预览将在这里显示</h2>
          <p>编辑器与实时预览将在 Markdown 数据模型完成后接入。</p>
        </div>
      </article>
    </section>
  );
}
