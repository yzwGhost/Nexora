const navigationSections = [
  { label: "空间", items: ["全部文件", "最近访问", "收藏"] },
  { label: "文件夹", items: ["工作", "个人", "归档"] },
  { label: "系统", items: ["回收站"] },
];

export function FilesView() {
  return (
    <section aria-label="文件" className="panel browser">
      <aside aria-label="文件夹导航" className="browser-sidebar">
        {navigationSections.map((section) => (
          <div className="side-section" key={section.label}>
            <p>{section.label}</p>
            {section.items.map((item, index) => (
              <button className={section.label === "空间" && index === 0 ? "side-row active" : "side-row"} key={item} type="button">
                {item}
              </button>
            ))}
          </div>
        ))}
      </aside>
      <div className="browser-main">
        <div className="page-toolbar">
          <p className="crumb">
            文件 / <strong>全部文件</strong>
          </p>
          <button className="button primary" disabled type="button">
            上传（待接入）
          </button>
          <label className="visually-hidden" htmlFor="file-search">
            搜索文件
          </label>
          <input disabled id="file-search" placeholder="搜索文件…" type="search" />
        </div>
        <div className="file-table" role="table">
          <div className="file-table-head" role="row">
            <span role="columnheader">名称</span>
            <span role="columnheader">修改时间</span>
            <span role="columnheader">大小</span>
          </div>
          <div className="file-empty" role="row">
            <div role="cell">
              <span aria-hidden="true">⌁</span>
              <strong>文件库尚未连接</strong>
              <p>完成数据与上传服务接入后，可在此管理 Markdown、PDF 和图片。</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
