import { SafeError } from './core.mjs';
import { mcpTransport, shopRead } from './mcp.mjs';

export const OFFICIAL = 'https://open.luckincoffee.com';
export const MCP = 'https://gwmcp.lkcoffee.com/order/user/mcp';

export function luckinAdapter(browser, onPhase = () => {}, options = {}) {
  return {
    async login(signal) {
      // No persistent profile, tracing, video, snapshots, DOM dumps, request logs,
      // clipboard permissions or model interface. Only this worker sees secrets.
      await options.beforeLogin?.();
      const context = await browser.newContext({ locale: 'zh-CN', acceptDownloads: false, viewport: { width: 430, height: 820 } });
      const close = () => { void context.close().catch(() => {}); };
      signal.addEventListener('abort', close, { once: true });
      try {
        if (signal.aborted) throw new SafeError('已取消');
        const page = await context.newPage();
        await page.addInitScript(() => {
          // Replace the official copy button's destination. Never touch the OS
          // clipboard. The slot is gated to the worker-initiated click only.
          let armed = false, value = null;
          Object.defineProperty(window, '__connectionBridge', { value: Object.freeze({
            arm() { armed = true; value = null; },
            take() { const result = value; armed = false; value = null; return result; },
          }) });
          Object.defineProperty(navigator, 'clipboard', { value: Object.freeze({
            async writeText(text) { if (armed) value = String(text); },
          }), configurable: false });
        });
        await page.goto(`${OFFICIAL}/mcp`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.getByText('登录', { exact: true }).click({ timeout: 15000 });
        onPhase('awaiting_official_login_or_token_control');
        // Human owns the official phone/OTP/terms UI. No agent observes it.
        // Use the official title attribute: accessible names can be affected by
        // icon labels. Exclude hidden duplicate controls before selecting first.
        const copy = page.locator('button[title="复制 Token"]:visible, button[title="复制Token"]:visible').first();
        const create = page.locator('button:visible').filter({ hasText: /^点击创建或者查看Token$/ }).first();
        let viewClosed = false;
        const stopView = async () => { if (!viewClosed) { await options.beforeCapture?.(); viewClosed = true; } };
        const deadline = Date.now() + 10 * 60 * 1000;
        while (!await copy.isVisible()) {
          if (signal.aborted || Date.now() > deadline) throw new SafeError('登录等待结束');
          if (await create.isVisible()) { await stopView(); onPhase('creating_or_viewing_token'); await create.click({ timeout: 10000 }); break; }
          await new Promise(resolve => setTimeout(resolve, 500));
        }
        await stopView();
        await copy.waitFor({ state: 'visible', timeout: 15000 });
        onPhase('capturing_via_official_ui');
        if (new URL(page.url()).origin !== OFFICIAL || signal.aborted) throw new SafeError('登录中断');
        await page.evaluate(() => window.__connectionBridge.arm());
        await copy.click({ timeout: 10000 });
        const token = await page.evaluate(() => window.__connectionBridge.take());
        if (typeof token !== 'string' || token.length < 16 || token.includes('<')) throw new SafeError('未接收到凭证');
        return token;
      } finally {
        signal.removeEventListener('abort', close);
        try { await options.afterLogin?.(); } finally { await context.close().catch(() => {}); }
      }
    },
    async check(token, signal) {
      // Only the fixed public-location shop query can be enabled.
      // Protocol and shop results do not establish membership ownership.
      const transport = mcpTransport(token, signal);
      const { send } = transport;
      try {
        const init = await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'personal-agent-connection-spike', version: '0.1' } } });
        if (init?.protocolVersion !== '2025-03-26') throw new SafeError('MCP 版本尚未支持');
        await send({ jsonrpc: '2.0', method: 'notifications/initialized' }, true);
        const listed = await send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
        if (!Array.isArray(listed?.tools) || !listed.tools.length) throw new SafeError('工具清单不可用');
        const read = options.businessRead ? await shopRead(send, listed.tools) : {};
        return { initialize: true, tools_list: true, tool_count: listed.tools.length, account_ownership: 'not_verified', business_read: 'not_executed', ...read }; 
      } finally { transport.dispose(); token = null; }
    },
  };
}
