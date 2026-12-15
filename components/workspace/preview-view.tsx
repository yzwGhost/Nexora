export function PreviewView() {
  return (
    <section aria-label="文件预览" className="panel preview-layout">
      <aside className="preview-details">
        <span aria-hidden="true" className="asset-type">PDF</span>
        <h1>尚未选择文件</h1>
        <p>文件信息会在连接数据服务后显示。</p>
        <dl>
          <div>
            <dt>所在位置</dt>
            <dd>—</dd>
          </div>
          <div>
            <dt>文件版本</dt>
            <dd>—</dd>
          </div>
          <div>
            <dt>存储状态</dt>
            <dd>等待连接</dd>
          </div>
        </dl>
      </aside>
      <div className="preview-main">
        <header className="preview-toolbar">
          <span>文件预览</span>
          <button className="button" disabled type="button">
            下载（待接入）
          </button>
        </header>
        <div className="preview-stage">
          <div className="preview-placeholder">
            <span aria-hidden="true">▧</span>
            <h2>选择一个文件以预览</h2>
            <p>图片和 PDF 会保持原始色彩，不应用深色模式反色。</p>
          </div>
        </div>
      </div>
    </section>
  );
}
