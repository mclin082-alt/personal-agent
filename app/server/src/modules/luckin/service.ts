import {
  addCoffeeOrder,
  coffeeMemoryBody,
  coffeeMemorySchema,
  LUCKIN_PREVIEW_TTL_MS,
  type LuckinErrorCode,
  type LuckinOrderView,
  type LuckinPreview,
  luckinPreviewSchema,
  type OrderLuckinArgs,
  usualCoffee,
} from '@pa/domain';
import type { Logger } from 'pino';
import { type AppDb, withUserScope } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';
import type { Memory } from '../memory/index.ts';
import {
  type LuckinClient,
  type LuckinOrderRequest,
  type LuckinPreviewData,
  LuckinRejected,
  LuckinUnavailable,
} from './client.ts';
import * as repo from './repo.ts';

/**
 * Luckin ordering (experiment LK01). Rules (AGENTS.md, Muse standard K5):
 * - The card shows Luckin's preview; the model's words never become order content.
 * - An order is created only by `confirm`, with exactly the stored request, at most once per card.
 * - A create call whose outcome is unclear (timeout, network, bad answer) is never retried; the
 *   card says "unknown" and the student checks the Luckin app. Luckin has no "list my orders" tool.
 */

export type LuckinResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: LuckinErrorCode };

export type StartOutcome =
  | { readonly kind: 'preview'; readonly order: LuckinOrderView; readonly note: string | null }
  | { readonly kind: 'no_store' | 'no_product' | 'no_usual' | 'unavailable' | 'not_enabled' };

export interface Luckin {
  /** Whether the `order_luckin` chat tool is offered to this student. */
  enabledFor(scope: UserScope): boolean;
  /** Finds a store and a drink and saves a preview card for this message. Creates no order. */
  start(scope: UserScope, messageId: string, args: OrderLuckinArgs): Promise<StartOutcome>;
  list(scope: UserScope): Promise<LuckinOrderView[]>;
  refreshPreview(scope: UserScope, id: string): Promise<LuckinResult<LuckinOrderView>>;
  confirm(scope: UserScope, id: string): Promise<LuckinResult<LuckinOrderView>>;
  status(scope: UserScope, id: string): Promise<LuckinResult<LuckinOrderView>>;
}

export interface LuckinOptions {
  readonly appDb: AppDb;
  /** null when no Luckin token is configured: the tool is not offered. */
  readonly client: LuckinClient | null;
  /** Students who may use the tool (LK01: the owner only). */
  readonly userIds: ReadonlySet<string>;
  /** Position used to find stores and required by createOrder. */
  readonly location: { readonly longitude: number; readonly latitude: number } | null;
  /** Coffee memory file (LK01-E03): written from paid orders, read for "the usual". */
  readonly memory: Memory | null;
  readonly log: Pick<Logger, 'info' | 'warn' | 'error'>;
  readonly now?: () => Date;
}

const ok = <T>(value: T): LuckinResult<T> => ({ ok: true, value });
const fail = (error: LuckinErrorCode): LuckinResult<never> => ({ ok: false, error });

function previewOf(d: LuckinPreviewData): LuckinPreview {
  return {
    storeName: d.shopInfo.deptName,
    storeAddress: d.shopInfo.address,
    items: d.productInfoList.map((p) => ({
      name: p.name,
      amount: Math.max(1, Math.round(p.amount)),
      options: p.additionDesc ?? '',
    })),
    price: d.discountPrice,
    listPrice: d.totalInitialPrice ?? d.discountPrice,
    pickupAt: d.aboutTime ? new Date(d.aboutTime).toISOString() : null,
  };
}

function view(row: repo.LuckinOrderRow, now: Date, pickupCode: string | null = null): LuckinOrderView {
  return {
    id: row.id,
    messageId: row.messageId,
    status: row.status,
    preview: luckinPreviewSchema.parse(row.preview),
    previewedAt: row.previewedAt.toISOString(),
    previewExpired:
      row.status === 'previewed' && now.getTime() - row.previewedAt.getTime() >= LUCKIN_PREVIEW_TTL_MS,
    payUrl: row.payUrl,
    payQrUrl: row.payQrUrl,
    orderStatusName: row.orderStatusName,
    orderStatusCode: row.orderStatusCode,
    pickupCode,
    failure: row.failure,
  };
}

export function createLuckin(opts: LuckinOptions): Luckin {
  const now = opts.now ?? (() => new Date());
  const { client, location, log } = opts;
  const db = opts.appDb;

  const enabledFor = (scope: UserScope) => Boolean(client && location && opts.userIds.has(scope.userId));

  async function load(scope: UserScope, id: string) {
    return withUserScope(db, scope, (tx) => repo.getOrder(scope, tx, id));
  }

  async function coffee(scope: UserScope) {
    const data = opts.memory ? await opts.memory.data(scope, 'coffee') : null;
    const parsed = coffeeMemorySchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  }

  /**
   * Adds a paid order to the coffee memory file, once per order (LK01-E03). Paid = Luckin reports
   * ordered, making, ready or done; an unpaid or cancelled order writes nothing.
   */
  async function rememberIfPaid(scope: UserScope, row: repo.LuckinOrderRow): Promise<void> {
    const code = row.orderStatusCode;
    if (!opts.memory || row.status !== 'created' || row.rememberedAt || code === null) return;
    if (code < 20 || code >= 100) return;
    const at = now();
    const claimed = await withUserScope(db, scope, (tx) => repo.claimRemember(scope, tx, row.id, at));
    if (!claimed) return;
    const req = claimed.request as LuckinOrderRequest;
    const preview = luckinPreviewSchema.parse(claimed.preview);
    const item = req.productList[0];
    const shown = preview.items[0];
    if (!item || !shown) return;
    await opts.memory.update(scope, 'coffee', (data) => {
      const parsed = coffeeMemorySchema.safeParse(data);
      const next = addCoffeeOrder(
        parsed.success ? parsed.data : null,
        {
          deptId: req.deptId,
          storeName: preview.storeName,
          productId: item.productId,
          skuCode: item.skuCode,
          name: shown.name,
          options: shown.options,
        },
        at,
      );
      return { data: next, body: coffeeMemoryBody(next) };
    });
  }

  return {
    enabledFor,

    async start(scope, messageId, args) {
      if (!client || !location || !enabledFor(scope)) return { kind: 'not_enabled' };
      try {
        const usual = usualCoffee(await coffee(scope));
        const shops = await client.shops(location.longitude, location.latitude, args.store);
        let shop = shops.find((s) => s.open);
        let note: string | null = null;
        if (!args.store && usual) {
          // The usual store first, if it is open now; otherwise the nearest open one, and say so.
          const usualShop =
            shops.find((s) => s.deptId === usual.deptId) ??
            (await client.shops(location.longitude, location.latitude, usual.storeName)).find(
              (s) => s.deptId === usual.deptId,
            );
          if (usualShop?.open) shop = usualShop;
          else if (shop) note = `你常去的${usual.storeName}现在不营业，换成了${shop.deptName}。`;
        }
        if (!shop) return { kind: 'no_store' };
        let product: { productId: number; skuCode: string };
        if (args.drink === null) {
          if (!usual) return { kind: 'no_usual' };
          product = { productId: usual.productId, skuCode: usual.skuCode };
        } else {
          const found = (await client.searchProducts(shop.deptId, args.drink))[0];
          if (!found) return { kind: 'no_product' };
          // The usual drink keeps the usual options: they live in its SKU.
          product =
            usual && found.productId === usual.productId
              ? { productId: usual.productId, skuCode: usual.skuCode }
              : found;
        }
        let productList = [{ productId: product.productId, skuCode: product.skuCode, amount: 1 }];
        let data: LuckinPreviewData;
        try {
          data = await client.preview(shop.deptId, productList);
        } catch (err) {
          // A remembered SKU may not exist at another store: look the drink up there by name.
          if (!(err instanceof LuckinRejected) || !usual || product.skuCode !== usual.skuCode) throw err;
          const found = (await client.searchProducts(shop.deptId, usual.name))[0];
          if (!found) return { kind: 'no_product' };
          productList = [{ productId: found.productId, skuCode: found.skuCode, amount: 1 }];
          data = await client.preview(shop.deptId, productList);
          note = `${note ?? ''}这家店的规格可能和你平时不同，请看清卡片。`;
        }
        const request: LuckinOrderRequest = {
          deptId: shop.deptId,
          productList,
          longitude: location.longitude,
          latitude: location.latitude,
          couponCodeList: data.couponCodeList ?? [],
        };
        const at = now();
        const row = await withUserScope(db, scope, async (tx) => {
          const inserted = await repo.insertOrder(scope, tx, {
            messageId,
            status: 'previewed',
            request,
            preview: previewOf(data),
            previewedAt: at,
          });
          // Reprocessing the same message keeps its first card.
          return (
            inserted ??
            (await repo.recentOrders(scope, tx, 50)).find((r) => r.messageId === messageId) ??
            null
          );
        });
        if (!row) return { kind: 'unavailable' };
        return { kind: 'preview', order: view(row, at), note };
      } catch (err) {
        if (err instanceof LuckinRejected || err instanceof LuckinUnavailable) {
          log.warn({ messageId, err: err.name }, 'luckin preview failed');
          return { kind: 'unavailable' };
        }
        throw err;
      }
    },

    async list(scope) {
      const at = now();
      const rows = await withUserScope(db, scope, (tx) => repo.recentOrders(scope, tx, 50));
      return rows.map((r) => view(r, at));
    },

    async refreshPreview(scope, id) {
      const row = await load(scope, id);
      if (!row) return fail('not_found');
      if (row.status !== 'previewed') return fail('not_previewed');
      if (!client || !enabledFor(scope)) return fail('unavailable');
      const req = row.request as LuckinOrderRequest;
      let data: LuckinPreviewData;
      try {
        data = await client.preview(req.deptId, req.productList);
      } catch (err) {
        if (err instanceof LuckinRejected || err instanceof LuckinUnavailable) return fail('unavailable');
        throw err;
      }
      const at = now();
      const updated = await withUserScope(db, scope, (tx) =>
        repo.updateOrder(
          scope,
          tx,
          id,
          {
            request: { ...req, couponCodeList: data.couponCodeList ?? [] },
            preview: previewOf(data),
            previewedAt: at,
            updatedAt: at,
          },
          'previewed',
        ),
      );
      return updated ? ok(view(updated, at)) : fail('not_previewed');
    },

    async confirm(scope, id) {
      if (!client || !enabledFor(scope)) return fail('unavailable');
      const at = now();
      const claimed = await withUserScope(db, scope, (tx) =>
        repo.claimForCreate(scope, tx, id, new Date(at.getTime() - LUCKIN_PREVIEW_TTL_MS), at),
      );
      if (!claimed) {
        const row = await load(scope, id);
        if (!row) return fail('not_found');
        if (row.status === 'previewed') return fail('preview_expired');
        // Already confirmed (second tap, second tab): show the order as it is; create nothing.
        return ok(view(row, at));
      }
      const req = claimed.request as LuckinOrderRequest;
      let set: Parameters<typeof repo.updateOrder>[3];
      try {
        const created = await client.createOrder(req);
        const orderId = created.orderIdStr ?? (created.orderId != null ? String(created.orderId) : null);
        set = orderId
          ? {
              status: 'created',
              luckinOrderId: orderId,
              payUrl: created.payOrderUrl ?? null,
              payQrUrl: created.payOrderQrCodeUrl ?? null,
              orderStatusCode: created.needPay === false ? 20 : 10,
              orderStatusName: created.needPay === false ? '下单成功' : '待付款',
            }
          : { status: 'unknown', failure: '瑞幸没有返回订单号，请在瑞幸 App 里查看是否已下单。' };
      } catch (err) {
        if (err instanceof LuckinRejected) {
          set = { status: 'failed', failure: err.msg || '瑞幸拒绝了这笔订单。' };
        } else {
          // Timeout, network, unreadable answer or anything unexpected: the order may exist. No retry.
          log.warn({ orderRowId: id, err: (err as Error).name }, 'luckin createOrder outcome unknown');
          set = { status: 'unknown', failure: '下单结果不明，请在瑞幸 App 的订单里查看，不要重复下单。' };
        }
      }
      const done = await withUserScope(db, scope, (tx) =>
        repo.updateOrder(scope, tx, id, { ...set, updatedAt: now() }, 'creating'),
      );
      log.info({ orderRowId: id, status: set.status }, 'luckin order confirmed');
      if (done) await rememberIfPaid(scope, done);
      return ok(view(done ?? claimed, now()));
    },

    async status(scope, id) {
      const row = await load(scope, id);
      if (!row) return fail('not_found');
      if (row.status !== 'created' || !row.luckinOrderId) return ok(view(row, now()));
      if (!client || !enabledFor(scope)) return fail('unavailable');
      try {
        const d = await client.orderDetail(row.luckinOrderId);
        const updated = await withUserScope(db, scope, (tx) =>
          repo.updateOrder(scope, tx, id, {
            orderStatusCode: d.orderStatus ?? row.orderStatusCode,
            orderStatusName: d.orderStatusName ?? row.orderStatusName,
            updatedAt: now(),
          }),
        );
        if (updated) await rememberIfPaid(scope, updated);
        return ok(view(updated ?? row, now(), d.takeMealCodeInfo?.code ?? null));
      } catch (err) {
        if (err instanceof LuckinRejected || err instanceof LuckinUnavailable) return fail('unavailable');
        throw err;
      }
    },
  };
}
