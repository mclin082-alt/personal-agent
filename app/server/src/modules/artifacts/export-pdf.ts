import { existsSync } from 'node:fs';
import { type CanvasRenderingContext2D, GlobalFonts, PDFDocument } from '@napi-rs/canvas';
import { type InlineRun, type MdBlock, parseMarkdown } from '@pa/domain';

/**
 * PDF export of an artifact, drawn with Skia (the same @napi-rs/canvas the server already uses
 * for scanned pages). Chinese needs a CJK font on the host: ARTIFACT_PDF_FONT, or one of the
 * usual Debian paths (the Docker image installs fonts-wqy-zenhei).
 */

const FONT_CANDIDATES = [
  '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
];
const FAMILY = 'PA Document';
let fontReady: boolean | null = null;

/** Registers the CJK font once; false when none is found (Chinese would print as boxes). */
export function ensurePdfFont(): boolean {
  if (fontReady !== null) return fontReady;
  const paths = [process.env.ARTIFACT_PDF_FONT, ...FONT_CANDIDATES].filter((p): p is string => Boolean(p));
  fontReady = paths.some((p) => existsSync(p) && GlobalFonts.registerFromPath(p, FAMILY) !== null);
  return fontReady;
}

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 56;
const WIDTH = PAGE_W - 2 * MARGIN;
const BODY = 11;
const SIZES = { 1: 20, 2: 15, 3: 12.5 } as const;
const TEXT = '#1f1f1f';
const MUTED = '#666666';
const LINK = '#1a56c4';

interface Style {
  readonly size: number;
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly color?: string;
}

interface Piece {
  readonly text: string;
  readonly run: InlineRun;
  readonly width: number;
}

/** Splits runs into breakable pieces: one per CJK character, one per Latin word or space. */
const TOKEN_RE = /[⺀-鿿豈-﫿＀-￯　-〿]|\s+|[^\s⺀-鿿豈-﫿＀-￯　-〿]+/g;

class Writer {
  private readonly doc: PDFDocument;
  private ctx: CanvasRenderingContext2D;
  private y = MARGIN;

  constructor(title: string) {
    this.doc = new PDFDocument({ title, creator: 'Personal Agent' });
    this.ctx = this.doc.beginPage(PAGE_W, PAGE_H);
    this.ctx.textBaseline = 'alphabetic';
  }

  private font(s: Style, run?: InlineRun) {
    const bold = s.bold || run?.bold;
    const italic = s.italic || run?.italic;
    this.ctx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${s.size}px "${FAMILY}", sans-serif`;
  }

  private ensure(height: number) {
    if (this.y + height <= PAGE_H - MARGIN) return;
    this.doc.endPage();
    this.ctx = this.doc.beginPage(PAGE_W, PAGE_H);
    this.y = MARGIN;
  }

  gap(h: number) {
    this.y += h;
  }

  /** Lays out runs in `width` starting at `x`; returns the lines of pieces. */
  private lines(runs: readonly InlineRun[], s: Style, width: number): Piece[][] {
    const out: Piece[][] = [[]];
    let used = 0;
    for (const run of runs) {
      this.font(s, run);
      for (const m of run.text.matchAll(TOKEN_RE)) {
        let text = m[0];
        const space = /^\s+$/.test(text);
        if (space) text = ' ';
        let w = this.ctx.measureText(text).width;
        const line = out[out.length - 1] as Piece[];
        if (space && line.length === 0) continue;
        if (used + w > width && line.length > 0) {
          if (space) continue;
          out.push([]);
          used = 0;
        }
        // A word longer than the line is cut by characters.
        while (w > width && text.length > 1) {
          let n = text.length - 1;
          while (n > 1 && this.ctx.measureText(text.slice(0, n)).width > width) n--;
          (out[out.length - 1] as Piece[]).push({ text: text.slice(0, n), run, width: width });
          out.push([]);
          text = text.slice(n);
          w = this.ctx.measureText(text).width;
        }
        (out[out.length - 1] as Piece[]).push({ text, run, width: w });
        used = (out[out.length - 1] as Piece[]).reduce((a, p) => a + p.width, 0);
      }
    }
    return out.filter((l, i) => l.length > 0 || i === 0);
  }

  /** Draws wrapped text; `prefix` (a bullet or number) hangs left of `x`. */
  text(runs: readonly InlineRun[], s: Style, x = MARGIN, width = WIDTH, prefix?: string) {
    const lineH = s.size * 1.6;
    const lines = this.lines(runs, s, width);
    lines.forEach((line, i) => {
      this.ensure(lineH);
      const base = this.y + s.size * 1.15;
      if (i === 0 && prefix) {
        this.font(s);
        this.ctx.fillStyle = s.color ?? TEXT;
        this.ctx.fillText(prefix, x - this.ctx.measureText(prefix).width - 6, base);
      }
      let cx = x;
      for (const p of line) {
        this.font(s, p.run);
        this.ctx.fillStyle = p.run.href ? LINK : p.run.code ? '#8a2b2b' : (s.color ?? TEXT);
        this.ctx.fillText(p.text, cx, base);
        if (p.run.href) {
          this.ctx.fillRect(cx, base + 1.5, p.width, 0.6);
          this.ctx.annotateLinkUrl(cx, this.y, cx + p.width, base + 3, p.run.href);
        }
        cx += p.width;
      }
      this.y += lineH;
    });
  }

  quote(runs: readonly InlineRun[]) {
    const top = this.y;
    this.text(runs, { size: BODY, color: MUTED }, MARGIN + 14, WIDTH - 14);
    // A bar on the left; a quote that crossed a page gets it on the new page only.
    const from = this.y < top ? MARGIN : top;
    this.ctx.fillStyle = '#d0d0d0';
    this.ctx.fillRect(MARGIN + 2, from + 2, 2.5, this.y - from - 4);
  }

  rule(color = '#cccccc') {
    this.ensure(10);
    this.ctx.fillStyle = color;
    this.ctx.fillRect(MARGIN, this.y + 4, WIDTH, 0.7);
    this.y += 10;
  }

  table(header: readonly (readonly InlineRun[])[], rows: readonly (readonly (readonly InlineRun[])[])[]) {
    const cols = Math.max(header.length, ...rows.map((r) => r.length), 1);
    const colW = WIDTH / cols;
    const pad = 5;
    const s: Style = { size: BODY - 1 };
    const lineH = s.size * 1.6;
    const drawRow = (cells: readonly (readonly InlineRun[])[], bold: boolean) => {
      const style = { ...s, bold };
      const laid = Array.from({ length: cols }, (_, c) => this.lines(cells[c] ?? [], style, colW - 2 * pad));
      const h = Math.max(...laid.map((l) => l.length)) * lineH + 2 * pad;
      this.ensure(h);
      const top = this.y;
      laid.forEach((lines, c) => {
        const x = MARGIN + c * colW;
        lines.forEach((line, i) => {
          let cx = x + pad;
          for (const p of line) {
            this.font(style, p.run);
            this.ctx.fillStyle = TEXT;
            this.ctx.fillText(p.text, cx, top + pad + i * lineH + s.size * 1.15);
            cx += p.width;
          }
        });
        this.ctx.strokeStyle = '#bbbbbb';
        this.ctx.lineWidth = 0.6;
        this.ctx.strokeRect(x, top, colW, h);
      });
      this.y += h;
    };
    drawRow(header, true);
    for (const r of rows) drawRow(r, false);
    this.gap(8);
  }

  close(): Buffer {
    this.doc.endPage();
    return this.doc.close();
  }
}

function draw(w: Writer, b: MdBlock) {
  switch (b.kind) {
    case 'heading':
      w.gap(b.level === 1 ? 4 : 8);
      w.text(b.runs, { size: SIZES[b.level], bold: true });
      if (b.level === 1) w.rule('#dddddd');
      w.gap(2);
      return;
    case 'paragraph':
      w.text(b.runs, { size: BODY });
      w.gap(5);
      return;
    case 'list':
      b.items.forEach((item, i) => {
        w.text(item, { size: BODY }, MARGIN + 18, WIDTH - 18, b.ordered ? `${i + 1}.` : '•');
      });
      w.gap(5);
      return;
    case 'quote':
      w.quote(b.runs);
      w.gap(5);
      return;
    case 'code':
      for (const line of b.text.split('\n')) w.text([{ text: line || ' ', code: true }], { size: BODY - 1 });
      w.gap(5);
      return;
    case 'rule':
      w.rule();
      return;
    case 'table':
      w.table(b.header, b.rows);
      return;
  }
}

export function artifactToPdf(title: string, body: string): Buffer {
  ensurePdfFont();
  const blocks = parseMarkdown(body);
  const w = new Writer(title);
  const first = blocks[0];
  if (!(first?.kind === 'heading' && first.level === 1))
    draw(w, { kind: 'heading', level: 1, runs: [{ text: title }] });
  for (const b of blocks) draw(w, b);
  return w.close();
}
