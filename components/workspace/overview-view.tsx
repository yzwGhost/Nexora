import Link from "next/link";

const emptyMetrics = [
  { label: "已同步设备", detail: "连接数据服务后显示" },
  { label: "Markdown 文档", detail: "创建首篇文档后显示" },
  { label: "最近同步", detail: "尚未连接 Turso · Kodo" },
];

export function OverviewView() {
  return (
    <div className="overview-view">
      <section aria-label="工作空间概览" className="summary-grid">
        {emptyMetrics.map((metric) => (
          <article className="panel metric" key={metric.label}>
            <p className="metric-title">{metric.label}</p>
            <p className="metric-value">—</p>
            <p className="metric-sub">{metric.detail}</p>
          </article>
        ))}
      </section>

      <section className="overview-columns">
        <article className="panel empty-panel">
          <div className="section-title">
            <span>最近访问</span>
            <Link href="/files">查看文件 →</Link>
          </div>
          <div className="empty-content">
            <span aria-hidden="true" className="empty-symbol">⌁</span>
            <h1>从第一个文件开始</h1>
            <p>连接数据服务后，最近访问的文件会显示在这里。</p>
          </div>
        </article>
        <article className="panel empty-panel">
          <div className="section-title">
            <span>活动</span>
            <small>等待数据</small>
          </div>
          <div className="empty-content">
            <span aria-hidden="true" className="empty-symbol">✦</span>
            <h2>工作记录将在这里出现</h2>
            <p>上传、保存和版本恢复都会保留清晰的活动记录。</p>
          </div>
        </article>
      </section>
    </div>
  );
}
