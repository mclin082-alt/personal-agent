import { describe, expect, it } from 'vitest';
import {
  claimsSaved,
  currentLines,
  hasSensitive,
  markExpired,
  redactSensitive,
  relationInWords,
  scopedExpired,
  scopedUntil,
  scopeSuffix,
  unverifiedQuotes,
  withoutSaveClaims,
} from './memory-guards.ts';
import { searchQuotedReply, searchResultSources } from './memory-search.ts';

describe('relationInWords', () => {
  const said = ['室友小王下周三去北京面试字节，他很紧张'];
  it('keeps only the words the person said', () => {
    expect(relationInWords('室友，同住', said)).toBe('室友');
    expect(relationInWords('室友（同住）', said)).toBe('室友');
    expect(relationInWords('室友', said)).toBe('室友');
  });
  it('keeps the whole line when it was said as is', () => {
    expect(relationInWords('大学室友', ['他是我大学室友'])).toBe('大学室友');
    expect(relationInWords('室友，同专业', ['小王是我室友，同专业的'])).toBe('室友，同专业');
  });
  it('is null when none of it was said', () => {
    expect(relationInWords('好朋友', said)).toBeNull();
    expect(relationInWords('室友', [])).toBeNull();
  });
  it('looks through every message given', () => {
    expect(relationInWords('室友，同专业', ['小王是我室友', '对，我们同专业'])).toBe('室友，同专业');
  });
});

describe('sensitive values', () => {
  it.each([
    '我的密码是 abc12345',
    '支付密码：123456',
    '验证码 482913',
    '验证码是8848',
    '身份证号 510104200001011234',
    '510104200001011234',
    '卡号 6222 0212 3456 7890 123',
    '学号2023123456',
    'wifi password: hunter22',
  ])('finds %s', (t) => {
    expect(hasSensitive(t)).toBe(true);
  });
  it.each([
    '银行卡密码存在手机备忘录里',
    '身份证在宿舍抽屉里',
    '验证码发到我邮箱了',
    '12月16日去北京面试',
    '电话 13800138000 是导员的',
    '增肌目标 120 斤',
    'spinning 课每周三',
  ])('lets %s through', (t) => {
    expect(hasSensitive(t)).toBe(false);
  });
  it('masks the value, keeps the rest', () => {
    expect(redactSensitive('记一下，验证码 482913，明天去银行')).toBe('记一下，[已隐去]，明天去银行');
    expect(redactSensitive(null)).toBeNull();
  });
});

describe('scoped lines', () => {
  it('writes range and end', () => {
    expect(scopeSuffix('这周内', '2026-12-13')).toBe('（范围：这周内；2026年12月13日后失效）');
    expect(scopeSuffix('考试周内，考完就不用了', null)).toBe('（范围：考试周内，考完就不用了）');
    expect(scopeSuffix(null, null)).toBe('');
  });
  const line = '- 晚上别提醒喝水（范围：这周内；2026年12月13日后失效）（12月7日起）';
  it('reads the last day and expires after it', () => {
    expect(scopedUntil(line)).toBe('2026-12-13');
    expect(scopedExpired(line, '2026-12-13')).toBe(false);
    expect(scopedExpired(line, '2026-12-14')).toBe(true);
    expect(scopedExpired('- 偏好清淡（12月7日）', '2030-01-01')).toBe(false);
  });
  it('leaves expired lines out of a prompt, marks them for upkeep', () => {
    const body = `## 偏好\n${line}\n- 偏好清淡（12月7日）`;
    expect(currentLines(body, '2026-12-10')).toBe(body);
    expect(currentLines(body, '2026-12-14')).toBe('## 偏好\n- 偏好清淡（12月7日）');
    expect(markExpired(body, '2026-12-14')).toContain('← 已过期');
  });
});

describe('save claims', () => {
  it('finds and strips sentences that say something was saved', () => {
    expect(claimsSaved('好的，记下了。')).toBe(true);
    expect(claimsSaved('明天 9 点出发。')).toBe(false);
    expect(withoutSaveClaims('好的，记下了。明天 9 点出发。')).toBe('明天 9 点出发。');
    expect(withoutSaveClaims('我记住了！')).toBe('');
  });
});

describe('quotes checked against the results', () => {
  const result = {
    conversation: [
      {
        hit: {
          at: '2026-12-03T06:20:00.000Z',
          from: 'student' as const,
          text: '一个月一次大检查，一周一次小检查',
        },
        before: null,
        after: { at: '2026-12-03T06:21:00.000Z', from: 'assistant' as const, text: '好，那就按这个节奏来' },
        score: 1,
      },
    ],
    other: [],
  };
  const sources = searchResultSources(result);
  it('passes exact quotes, ignoring edge punctuation and spaces', () => {
    expect(unverifiedQuotes('12月3日你说：「一个月一次大检查，一周一次小检查。」', sources)).toEqual([]);
    expect(unverifiedQuotes('我回的是「好，那就按这个节奏来」', sources)).toEqual([]);
    expect(unverifiedQuotes('你说「一个月一次大检查…一周一次小检查」', sources)).toEqual([]);
  });
  it('flags a quote the results do not hold', () => {
    expect(unverifiedQuotes('我当时说「每周日21:00复盘」', sources)).toEqual(['每周日21:00复盘']);
  });
  it('falls back to the hits word for word', () => {
    const r = searchQuotedReply(result);
    expect(r).toContain('12月3日 14:20 你说：「一个月一次大检查，一周一次小检查」');
    expect(
      searchQuotedReply({
        conversation: [],
        other: [
          {
            where: 'memory',
            label: 'MEMORY.md',
            at: '2026-12-03T06:20:00.000Z',
            text: '只做到 120 斤',
            score: 1,
          },
        ],
      }),
    ).toContain('不是你的原话');
  });
});

describe('relationSaidFor', () => {
  it('finds the word said next to the name, and nothing else', async () => {
    const { relationSaidFor } = await import('./memory-guards.ts');
    expect(relationSaidFor('小王', ['我室友小王下周三去北京面试字节'])).toBe('室友');
    expect(relationSaidFor('阿青', ['我表姐阿青1月10日结婚'])).toBe('表姐');
    expect(relationSaidFor('小王', ['小王是我室友'])).toBe('室友');
    expect(relationSaidFor('李老师', ['明天要交给李老师'])).toBeNull();
    expect(relationSaidFor('小王', ['小王明天来'])).toBeNull();
    expect(relationSaidFor('小王', ['我好朋友小王'])).toBe('好朋友');
  });
});
