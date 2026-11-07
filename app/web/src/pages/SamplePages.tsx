/**
 * Ideas and Libraries tabs (docs/design/ui-muse-style.md). Nothing is generated yet, so each
 * tab shows labelled sample cards that explain what it is for. They are examples, never agent output.
 */
function Sample({ title, body, meta }: { title: string; body: string; meta?: string }) {
  return (
    <li className="sample-card">
      <span className="badge">示例 Example</span>
      <p className="sample-title">{title}</p>
      <p className="muted small">{body}</p>
      {meta && <p className="sample-meta">{meta}</p>}
    </li>
  );
}

export function IdeasPage() {
  return (
    <section>
      <h2 className="page-title">Ideas</h2>
      <p className="muted small">助理以后会主动提出的建议。下面是示例，还不会真的出现。</p>
      <ul className="list-plain">
        <Sample title="每天 8:00 给你发一份今日待办早报" body="需要「定时」功能和提醒渠道，暂未开放。" />
        <Sample
          title="发现两个截止时间在同一天，要提前一天提醒你吗？"
          body="助理发现冲突后，问你要不要调整提醒。"
        />
        <Sample title="四六级报名下周开始，要帮你记下来吗？" body="来自校园日历的常见事项。" />
      </ul>
    </section>
  );
}

export function LibrariesPage() {
  return (
    <section>
      <h2 className="page-title">Libraries</h2>
      <p className="muted small">助理整理好的成果会存放在这里。下面是示例。</p>
      <ul className="list-plain">
        <Sample title="本学期截止时间汇总" body="把所有通知里的截止时间排成一张表。" meta="DOCX" />
        <Sample title="选课通知摘要" body="要求、时间、地点一页看完。" meta="NOTE" />
        <Sample title="材料清单：奖学金申请" body="要交的材料和每项的状态。" meta="CHECKLIST" />
      </ul>
    </section>
  );
}
