import { api } from '$lib/api';

let confirmHandler = null;

/** 注册「本次扣X豆」确认处理器，返回 Promise<boolean>（true=确认扣豆） */
export function setConfirmHandler(fn) { confirmHandler = fn; }

function withQuery(p, q) { return p + (p.includes('?') ? '&' : '?') + q; }

/**
 * 请求航班端点，自动处理扣豆确认流程：
 * 后端返回 402 + needConfirm 时调用已注册的确认处理器，确认后带 confirm=1 重试。
 * 成功返回解析后的 JSON；取消时抛出 { cancelled: true } 的错误。
 */
export async function flightsQuery(path, opts = {}) {
	const r = await api(path, opts);
	let d = null;
	try { d = await r.json(); } catch { /* ignore */ }

	if (r.status === 402 && d?.needConfirm && confirmHandler) {
		const ok = await confirmHandler(d.cost, d.platformRemaining);
		if (!ok) { const err = new Error('已取消查询'); err.cancelled = true; throw err; }
		const r2 = await api(withQuery(path, 'confirm=1'), opts);
		let d2 = null;
		try { d2 = await r2.json(); } catch { /* ignore */ }
		if (!r2.ok) throw new Error(d2?.error || '查询失败');
		return d2;
	}

	if (!r.ok) throw new Error(d?.error || '查询失败');
	return d;
}
