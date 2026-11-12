import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { WebSearch, WebSearchOutcome } from '../src/modules/websearch/index.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { fakeLlm, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

const REPORT = `# 六级备考指南

报名时间是 9 月中旬[1]，考试在 12 月[2]。

## 时间安排

| 阶段 | 内容 |
| --- | --- |
| 9 月 | 词汇 |

- 每天背 50 个单词
- 每周一套真题

## 参考来源

1. 模型自己加的来源，应被去掉`;

/** Libraries: write_document researches, writes, saves an artifact, and the student downloads it. */
describe('artifacts (write_document)', () => {
  let dbs: TestDatabases;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  let queries: string[];
  const clock = new Date('2026-11-04T02:00:00Z');
  const outcome: WebSearchOutcome = {
    ok: true,
    results: [
      {
        title: '六级报名通知',
        url: 'https://cet.example.cn/a',
        site: 'cet.example.cn',
        text: '报名 9 月中旬。',
        date: '2026-08-01',
      },
      { title: '考试安排', url: 'https://cet.example.cn/b', site: null, text: '考试 12 月。', date: null },
    ],
  };
  const webSearch: WebSearch = {
    provider: 'test-search',
    async search(query) {
      queries.push(query);
      return outcome;
    },
  };
  const req = (user: TestUser, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  const ask = async (user: TestUser, text: string) => {
    await req(user, 'POST', '/api/messages', { text });
    await stack.drain();
    return (await req(user, 'GET', '/api/conversation')).json().messages.at(-1);
  };

  async function build(agentUsers: TestUser[] = [], extra: Partial<typeof testConfig> = {}) {
    await app?.close();
    stack = await buildTestStack(dbs, {
      llm: llm.client,
      now: () => clock,
      webSearch,
      config: { ...testConfig, AGENT_RUNTIME_USER_IDS: agentUsers.map((u) => u.id), ...extra },
    });
    app = stack.app;
  }

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    llm = fakeLlm();
    queries = [];
    await build();
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('is offered in the chat, and not when switched off', async () => {
    llm.push('你好！');
    await ask(a, '你好');
    expect(llm.calls[0]?.tools?.map((t) => t.name)).toContain('write_document');
    await build([], { DOCUMENTS_ENABLED: false } as Partial<typeof testConfig>);
    llm.push('你好！');
    await ask(a, '你好呀');
    expect(llm.calls[1]?.tools?.map((t) => t.name)).not.toContain('write_document');
  });

  it('searches, writes, saves the document with server-made sources and shows a card', async () => {
    llm.push(
      toolCall('write_document', {
        title: '六级备考指南',
        request: '帮我做个六级备考调研',
        search_query: '2026 六级 报名时间',
      }),
      REPORT,
    );
    const reply = await ask(a, '帮我做个六级备考调研，出一份报告');
    expect(queries).toEqual(['2026 六级 报名时间']);
    // The writing call gets the numbered results and the larger output budget.
    const writing = llm.calls[1];
    expect(writing?.tools).toBeUndefined();
    expect(writing?.user).toContain('[1] 六级报名通知');
    expect(writing?.maxOutputTokens).toBe(3000);
    // Plain text, not JSON mode: the live provider rejects JSON mode for a Markdown prompt (B17).
    expect(writing?.output).toBe('text');
    expect(reply.artifact).toMatchObject({ title: '六级备考指南', kind: 'report' });
    expect(reply.text).toContain('《六级备考指南》');

    const list = (await req(a, 'GET', '/api/artifacts')).json().artifacts;
    expect(list).toHaveLength(1);
    const doc = (await req(a, 'GET', `/api/artifacts/${list[0].id}`)).json();
    expect(doc.body).not.toContain('模型自己加的来源');
    expect(doc.body).toContain('## 参考来源');
    expect(doc.body).toContain('1. [六级报名通知](https://cet.example.cn/a)（cet.example.cn，2026-08-01）');
    expect(doc.body).toContain('2. [考试安排](https://cet.example.cn/b)');
  });

  it('downloads as Word, PDF and Markdown; other students get 404', async () => {
    llm.push(
      toolCall('write_document', { title: '六级/备考', request: '写一份计划', search_query: null }),
      REPORT,
    );
    const reply = await ask(a, '写一份六级备考计划');
    expect(queries).toEqual([]);
    const id = reply.artifact.id;

    const docx = await req(a, 'GET', `/api/artifacts/${id}/download?format=docx`);
    expect(docx.statusCode).toBe(200);
    expect(docx.rawPayload.subarray(0, 2).toString()).toBe('PK');
    expect(docx.headers['content-disposition']).toContain(
      `filename*=UTF-8''${encodeURIComponent('六级 备考.docx')}`,
    );

    const pdf = await req(a, 'GET', `/api/artifacts/${id}/download?format=pdf`);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    const md = await req(a, 'GET', `/api/artifacts/${id}/download?format=md`);
    expect(md.payload).toContain('# 六级备考指南');

    expect((await req(a, 'GET', `/api/artifacts/${id}/download?format=exe`)).statusCode).toBe(400);
    expect((await req(b, 'GET', `/api/artifacts/${id}`)).statusCode).toBe(404);
    expect((await req(b, 'GET', `/api/artifacts/${id}/download?format=pdf`)).statusCode).toBe(404);
    expect((await req(b, 'DELETE', `/api/artifacts/${id}`)).statusCode).toBe(404);
    expect((await req(b, 'GET', '/api/artifacts')).json().artifacts).toEqual([]);

    expect((await req(a, 'DELETE', `/api/artifacts/${id}`)).statusCode).toBe(204);
    expect((await req(a, 'GET', '/api/artifacts')).json().artifacts).toEqual([]);
    // The chat reply stays; its card is gone.
    expect((await req(a, 'GET', '/api/conversation')).json().messages.at(-1).artifact).toBeNull();
  });

  it('tells the student when the writing fails, and saves nothing', async () => {
    llm.push(toolCall('write_document', { title: '计划', request: '写一份计划', search_query: null }), 'ok');
    const reply = await ask(a, '写一份计划');
    expect(reply.artifact).toBeNull();
    expect(reply.text).toContain('没能写成');
    expect((await req(a, 'GET', '/api/artifacts')).json().artifacts).toEqual([]);
  });

  it('in an agent run, writes from every search the run did', async () => {
    await build([a]);
    llm.push(
      toolCall('web_search', { query: '六级 报名' }),
      toolCall('web_search', { query: '六级 考试 时间' }),
      toolCall('write_document', { title: '六级调研', request: '六级调研', search_query: null }),
      REPORT,
      '',
    );
    const reply = await ask(a, '帮我调研一下六级');
    expect(queries).toEqual(['六级 报名', '六级 考试 时间']);
    // Same two results from both searches: de-duplicated by URL.
    const writing = llm.calls[3];
    expect(writing?.user).toContain('[2] 考试安排');
    expect(writing?.user).not.toContain('[3]');
    expect(reply.artifact).toMatchObject({ title: '六级调研' });
  });
});
