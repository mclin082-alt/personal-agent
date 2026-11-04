import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from './logger.ts';

function capture() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      lines.push(chunk.toString());
      cb();
    },
  });
  return { lines, stream };
}

describe('logger redaction', () => {
  it('never writes message text, credentials or identifiers', () => {
    const { lines, stream } = capture();
    const log = createLogger('info', stream);
    log.info(
      {
        messageId: 'msg_1',
        text: '高数作业周五交 取件码 8-3-1024',
        password: 'hunter2',
        token: 'tok_abc',
        phone: '13800000000',
        email: 'a@b.cn',
        message: { text: 'nested secret', content: 'nested content' },
        connection: { credential: 'wx-cred', accessToken: 'at' },
        req: { headers: { cookie: 'sid=abc', authorization: 'Bearer xyz' } },
      },
      'received',
    );
    const out = lines.join('');
    expect(out).toContain('msg_1');
    for (const secret of [
      '高数作业',
      '8-3-1024',
      'hunter2',
      'tok_abc',
      '13800000000',
      'a@b.cn',
      'nested secret',
      'nested content',
      'wx-cred',
      'sid=abc',
      'Bearer xyz',
    ]) {
      expect(out).not.toContain(secret);
    }
    expect(out).toContain('[REDACTED]');
  });
});
