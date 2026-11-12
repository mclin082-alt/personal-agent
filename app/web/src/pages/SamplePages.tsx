/**
 * Ideas tab (docs/design/ui-muse-style.md): one-off things the assistant can do today. Goals live
 * in Tasks (B05) and are not repeated here; features that do not exist yet (scheduled reports,
 * proactive suggestions) are not shown at all (owner, 2026-11-12). Libraries is in LibrariesPage.tsx.
 */
/**
 * Prompts that work today (B06). Tapping one opens Chat with the text in the box, so the student
 * can edit it before sending. Each matches a tool that exists: task from a notice, calendar event,
 * today's overview, weather, web search, research report.
 */
const TRY_PROMPTS: readonly { label: string; text: string }[] = [
  {
    label: '粘贴一条通知，变成任务',
    text: '【学院通知】各位同学：请于本周五 17:00 前把奖学金申请表交到学院 302 办公室，需本人签字。',
  },
  { label: '记一个日程', text: '明天下午 2 点到 2 点半和导师 coffee chat' },
  { label: '看看今天', text: '今天有什么事' },
  { label: '查天气', text: '明天上海要带伞吗' },
  { label: '联网搜索', text: '今年下半年英语四六级考试是哪天' },
  { label: '写一份调研报告', text: '帮我调研一下今年英语六级怎么备考，整理成一份报告' },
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
    </section>
  );
}
