import { useState } from 'react';
import { MoreIcon } from '../Icons.tsx';

/**
 * Ideas (ADR 0044, Muse's layout): offers in the assistant's voice, 「我可以……」, a title and one
 * line each, in groups; the ··· menu hides one. Every offer matches a tool that works today, and
 * tapping one opens Chat with the text in the box to edit before sending. Written by us for now;
 * Muse writes them from what it knows about the person, which is the next step.
 */
interface Idea {
  readonly id: string;
  readonly title: string;
  readonly line: string;
  readonly text: string;
}

const GROUPS: readonly { title: string | null; ideas: readonly Idea[] }[] = [
  {
    title: null,
    ideas: [
      {
        id: 'notice',
        title: '把一条通知变成待办',
        line: '把收到的通知、群消息或截图发给我，我会拆出要做的事和截止时间，到点前提醒你。',
        text: '【学院通知】各位同学：请于本周五 17:00 前把奖学金申请表交到学院 302 办公室，需本人签字。',
      },
      {
        id: 'today',
        title: '每天早上，先看今天有什么',
        line: '问我一句，我按时间把今天的日程和要交的东西排给你，过期的放在最前面。',
        text: '今天有什么事',
      },
      {
        id: 'report',
        title: '帮你调研一件事，写成一份文档',
        line: '我先联网搜，再写成一份带来源的报告，放进资料库，可以下载 Word 或 PDF。',
        text: '帮我调研一下今年英语六级怎么备考，整理成一份报告',
      },
    ],
  },
  {
    title: '出行',
    ideas: [
      {
        id: 'weather',
        title: '出门前，看看要不要带伞',
        line: '告诉我城市和哪天，我查好天气，说清楚要不要带伞、穿多少。',
        text: '明天上海要带伞吗',
      },
      {
        id: 'search',
        title: '查一件你拿不准的事',
        line: '开放时间、考试日期、报名截止，我联网查，答案带上来源。',
        text: '今年下半年英语四六级考试是哪天',
      },
    ],
  },
  {
    title: '日程',
    ideas: [
      {
        id: 'event',
        title: '一句话放进日历',
        line: '说时间和事情就行，我放进日历，开始前提醒你。',
        text: '明天下午 2 点到 2 点半和导师 coffee chat',
      },
    ],
  },
  {
    title: '健康与习惯',
    ideas: [
      {
        id: 'goal',
        title: '把一个目标拆成每周要做的事',
        line: '告诉我想做到什么、什么时候有空，我排成每周的打卡放进日历，每周看进度。',
        text: '我想一个月内减重 3 公斤，现在 62 公斤。每周一、三、五晚上 7 点能去健身房。帮我定个计划。',
      },
    ],
  },
];

const HIDDEN_KEY = 'ideas.hidden';
const readHidden = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

export function IdeasPage({ onTry }: { onTry: (text: string) => void }) {
  const [hidden, setHidden] = useState<string[]>(readHidden);
  const [menu, setMenu] = useState<string | null>(null);
  const hide = (id: string) => {
    const next = [...hidden, id];
    setHidden(next);
    setMenu(null);
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
  };
  return (
    <section className="m-page">
      <h1 className="m-title">灵感</h1>
      {GROUPS.map((g) => {
        const ideas = g.ideas.filter((i) => !hidden.includes(i.id));
        if (ideas.length === 0) return null;
        return (
          <div key={g.title ?? 'top'} className="idea-group">
            {g.title && <h2 className="m-subtitle">{g.title}</h2>}
            <ul className="list-plain">
              {ideas.map((i) => (
                <li key={i.id} className="idea">
                  <span className="idea-dot" aria-hidden="true" />
                  <button type="button" className="idea-main" onClick={() => onTry(i.text)}>
                    <span className="idea-title">{i.title}</span>
                    <span className="idea-line">{i.line}</span>
                  </button>
                  <div className="idea-more">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="更多"
                      aria-expanded={menu === i.id}
                      onClick={() => setMenu(menu === i.id ? null : i.id)}
                    >
                      <MoreIcon />
                    </button>
                    {menu === i.id && (
                      <div className="m-menu" role="menu">
                        <button type="button" role="menuitem" onClick={() => onTry(i.text)}>
                          试试
                        </button>
                        <button type="button" role="menuitem" onClick={() => hide(i.id)}>
                          不感兴趣
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {hidden.length > 0 && (
        <button
          type="button"
          className="link small"
          onClick={() => {
            setHidden([]);
            localStorage.removeItem(HIDDEN_KEY);
          }}
        >
          显示隐藏的 {hidden.length} 条
        </button>
      )}
    </section>
  );
}
