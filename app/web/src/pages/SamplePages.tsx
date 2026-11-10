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

/**
 * Prompts that work today (B06). Tapping one opens Chat with the text in the box, so the student
 * can edit it before sending. Each matches a tool that exists: task from a notice, calendar event,
 * today's overview, goal plan, weather, web search.
 */
const TRY_PROMPTS: readonly { label: string; text: string }[] = [
  {
    label: '粘贴一条通知，变成任务',
    text: '【学院通知】各位同学：请于本周五 17:00 前把奖学金申请表交到学院 302 办公室，需本人签字。',
  },
  { label: '记一个日程', text: '明天下午 2 点到 2 点半和导师 coffee chat' },
  { label: '看看今天', text: '今天有什么事' },
  { label: '定一个目标', text: '这个月想每周跑步 3 次，每次 30 分钟' },
  { label: '查天气', text: '明天上海要带伞吗' },
  { label: '联网搜索', text: '今年下半年英语四六级考试是哪天' },
];

export function IdeasPage({ onTry }: { onTry: (text: string) => void }) {
  return (
    <section>
      <h2 className="page-title">Ideas</h2>
      <h3 className="group-title">试试这样问</h3>
      <p className="muted small">点一下，内容会填进聊天框，改一改再发。也可以直接发通知截图或 PDF。</p>
      <ul className="list-plain try-list">
        {TRY_PROMPTS.map((p) => (
          <li key={p.label}>
            <button type="button" className="try-card" onClick={() => onTry(p.text)}>
              <span className="try-label">{p.label}</span>
              <span className="try-text">{p.text}</span>
            </button>
          </li>
        ))}
      </ul>
      <h3 className="group-title">以后会主动提出的建议</h3>
      <p className="muted small">下面是示例，还不会真的出现。</p>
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
