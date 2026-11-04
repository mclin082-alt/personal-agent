import { describe, expect, it } from 'vitest';
import { extractionUserPrompt, parseJsonReply } from './prompt.ts';

describe('prompt helpers', () => {
  it('parses JSON wrapped in a code fence or text, and rejects non-JSON', () => {
    expect(parseJsonReply('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonReply('Sure: {"a":{"b":2}} done')).toEqual({ a: { b: 2 } });
    expect(parseJsonReply('no json here')).toBeNull();
    expect(parseJsonReply('{broken')).toBeNull();
  });

  it('puts the notice in a delimited block with the message time, and truncates it', () => {
    const p = extractionUserPrompt({ text: 'x'.repeat(5000), receivedAt: new Date('2026-11-04T02:00:00Z') });
    expect(p).toContain('Message time: 2026-11-04T10:00:00+08:00');
    expect(p).toMatch(/<notice>\nx{4000}\n<\/notice>$/);
    expect(p).not.toContain('earlier_notice');
  });
});
