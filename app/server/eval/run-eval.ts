/**
 * Extraction evaluation (architecture §7, ADR 0017). Synthetic samples only.
 *
 *   pnpm eval          # calls the configured model (needs MODEL_API_KEY); ~21 calls
 *   pnpm eval --dry    # builds every model input without calling a model
 *
 * Results are printed per input kind (text, WeChat-shaped text, several notices in one paste, image, PDF text, scanned PDF) and written to
 * eval/results/<time>.json (git-ignored). Model calls here are not metered per student.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildProposalDraft, extractionSchema, type ProposalDraft } from '@pa/domain';
import {
  buildModelInput,
  EXTRACTION_SYSTEM_PROMPT,
  parseJsonReply,
} from '../src/modules/understanding/index.ts';
import { loadConfig } from '../src/platform/config.ts';
import { createOpenAiCompatibleClient } from '../src/platform/llm.ts';
import { type Expected, type Score, scoreDraft, summarize } from './score.ts';

type Kind = 'text' | 'wechat' | 'wechat-multi' | 'image' | 'pdf-text' | 'pdf-scan';
interface Sample {
  readonly id: string;
  readonly input: Kind;
  readonly text: string;
  readonly expected: Expected;
}

const here = new URL('./', import.meta.url);
const spec = JSON.parse(readFileSync(new URL('samples.json', here), 'utf8')) as {
  receivedAt: string;
  samples: Sample[];
};
const receivedAt = new Date(spec.receivedAt);
const dry = process.argv.includes('--dry');
const config = loadConfig();
if (!dry && !config.MODEL_API_KEY) {
  console.error('MODEL_API_KEY is not set. Put it in the untracked .env, or run with --dry.');
  process.exit(2);
}
const client = (model: string) =>
  createOpenAiCompatibleClient({
    baseUrl: config.MODEL_BASE_URL,
    apiKey: config.MODEL_API_KEY ?? '',
    model,
    timeoutMs: config.MODEL_TIMEOUT_MS,
    ...(config.MODEL_EXTRA_BODY ? { extraBody: config.MODEL_EXTRA_BODY } : {}),
  });
const textModel = client(config.MODEL_NAME);
const visionModel = client(config.MODEL_VISION_NAME);

const rows: {
  id: string;
  kind: Kind;
  score: Score;
  tokens: number;
  ms: number;
  images: number;
  error?: string;
}[] = [];
for (const s of spec.samples) {
  const file = s.input === 'image' ? `${s.id}.png` : s.input.startsWith('pdf') ? `${s.id}.pdf` : null;
  const input = await buildModelInput({
    text: file ? '' : s.text,
    receivedAt,
    attachments: file
      ? [
          {
            kind: s.input === 'image' ? 'image' : 'pdf',
            name: file,
            bytes: readFileSync(new URL(`samples/${file}`, here)),
          },
        ]
      : [],
  });
  if (dry) {
    console.log(`${s.id}\t${s.input}\timages=${input.images.length}\tkinds=${[...input.kinds].join(',')}`);
    continue;
  }
  const llm = input.images.length > 0 ? visionModel : textModel;
  let draft: ProposalDraft | null = null;
  let tokens = 0;
  let error: string | undefined;
  const started = Date.now();
  try {
    const res = await llm.complete({
      system: EXTRACTION_SYSTEM_PROMPT,
      user: input.user,
      images: input.images,
      maxOutputTokens: config.MODEL_MAX_OUTPUT_TOKENS,
    });
    tokens = res.inputTokens + res.outputTokens;
    const parsed = extractionSchema.safeParse(parseJsonReply(res.text));
    if (parsed.success) draft = buildProposalDraft(parsed.data, receivedAt);
    else error = 'schema';
  } catch (err) {
    error = (err as Error).message;
  }
  const ms = Date.now() - started;
  const score = scoreDraft(draft, s.expected);
  rows.push({
    id: s.id,
    kind: s.input,
    score,
    tokens,
    ms,
    images: input.images.length,
    ...(error ? { error } : {}),
  });
  console.log(
    `${s.id}\t${s.input}\t${score.all ? 'ok' : 'MISS'}\t${ms} ms\t${tokens} tok${score.all ? '' : `\t${JSON.stringify(score)}`}${error ? `\t${error}` : ''}`,
  );
}

if (!dry) {
  const kinds: Kind[] = ['text', 'wechat', 'wechat-multi', 'image', 'pdf-text', 'pdf-scan'];
  const summary = Object.fromEntries([
    ...kinds.map((k) => [k, summarize(rows.filter((r) => r.kind === k).map((r) => r.score))]),
    ['all', summarize(rows.map((r) => r.score))],
  ]);
  console.table(summary);
  const times = rows.map((r) => r.ms).sort((a, b) => a - b);
  const at = (q: number) => times[Math.min(times.length - 1, Math.floor(q * times.length))] ?? 0;
  console.log(`latency ms: median ${at(0.5)}, p90 ${at(0.9)}, max ${times.at(-1) ?? 0}`);
  mkdirSync(new URL('results/', here), { recursive: true });
  const out = new URL(`results/${new Date().toISOString().replace(/[:.]/g, '-')}.json`, here);
  writeFileSync(
    out,
    JSON.stringify(
      { models: { text: config.MODEL_NAME, vision: config.MODEL_VISION_NAME }, summary, rows },
      null,
      2,
    ),
  );
  console.log(`written ${out.pathname}`);
}
