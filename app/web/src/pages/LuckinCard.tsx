import type { LuckinOrderView } from '@pa/domain';
import { useState } from 'react';
import { confirmLuckinOrder, luckinErrorText, luckinOrderStatus, refreshLuckinOrder } from '../api/luckin.ts';

/**
 * LK01 order card. Everything shown comes from Luckin's preview or status. One button creates the
 * order from exactly this preview and opens payment; the student pays in WeChat.
 */
export function LuckinCard({ order, onChanged }: { order: LuckinOrderView; onChanged: () => void }) {
  const [o, setO] = useState(order);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = o.preview;

  async function run(fn: () => Promise<LuckinOrderView>) {
    setBusy(true);
    setError(null);
    try {
      const next = await fn();
      setO(next);
      return next;
    } catch (err) {
      setError(luckinErrorText(err));
      return null;
    } finally {
      setBusy(false);
      onChanged();
    }
  }

  async function orderAndPay() {
    // Open the tab inside the tap so the browser does not block it; point it at payment once created.
    const tab = window.open('', '_blank');
    const next = await run(() => confirmLuckinOrder(o.id));
    if (tab && next?.status === 'created' && next.payUrl) tab.location.href = next.payUrl;
    else tab?.close();
  }

  return (
    <div className="proposal luckin">
      <dl>
        <dt>门店</dt>
        <dd>
          {p.storeName}
          <span className="muted small"> · {p.storeAddress}</span>
        </dd>
        <dt>饮品</dt>
        <dd>
          {p.items.map((i) => (
            <div key={`${i.name}-${i.options}`}>
              {i.name}
              {i.amount > 1 ? ` ×${i.amount}` : ''} <span className="muted small">{i.options}</span>
            </div>
          ))}
        </dd>
        <dt>实付</dt>
        <dd>
          ¥{p.price}
          {p.listPrice > p.price && <span className="muted small"> 原价 ¥{p.listPrice}</span>}
        </dd>
        {p.pickupAt && (
          <>
            <dt>预计取餐</dt>
            <dd>
              {new Date(p.pickupAt).toLocaleTimeString('zh-CN', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Asia/Shanghai',
              })}
            </dd>
          </>
        )}
      </dl>
      {o.status === 'previewed' &&
        (o.previewExpired ? (
          <div className="row">
            <button type="button" disabled={busy} onClick={() => run(() => refreshLuckinOrder(o.id))}>
              刷新预览
            </button>
            <span className="muted small">预览超过 10 分钟，价格和优惠可能变了。</span>
          </div>
        ) : (
          <div className="row">
            <button type="button" disabled={busy} onClick={orderAndPay}>
              下单并去付款
            </button>
          </div>
        ))}
      {o.status === 'creating' && (
        <p className="muted small">正在下单… 结果不明时请在瑞幸 App 的订单里查看，不要重复下单。</p>
      )}
      {o.status === 'created' && (
        <div className="row">
          <span className="small">
            {o.orderStatusName ?? '已下单'}
            {o.pickupCode ? ` · 取餐码 ${o.pickupCode}` : ''}
          </span>
          {o.payUrl && (o.orderStatusCode === null || o.orderStatusCode === 10) && (
            <a className="button" href={o.payUrl} target="_blank" rel="noreferrer">
              去付款
            </a>
          )}
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => run(() => luckinOrderStatus(o.id))}
          >
            刷新状态
          </button>
        </div>
      )}
      {(o.status === 'unknown' || o.status === 'failed') && <p className="error small">{o.failure}</p>}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
