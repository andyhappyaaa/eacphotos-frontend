<script>
	import { onMount } from 'svelte';
	import { api } from '$lib/api';
	import { requireAuth } from '$lib/auth-guard';
	import { showToast } from '$lib/stores/toast';

	let balance = $state(0);
	let totalCharged = $state(0);
	/** @type {Array<Record<string, any>>} */
	let transactions = $state([]);
	let loading = $state(true);
	let charging = $state(false);

	const TYPE_LABEL = { charge: '充值', refund: '退款', query: '查询', upload: '上传', grant: '赠送' };

	async function load() {
		loading = true;
		try {
			const r = await api('/api/wallet');
			const d = await r.json();
			if (!r.ok) throw new Error(d?.error || '加载失败');
			balance = d.balance || 0;
			totalCharged = d.totalCharged || 0;
			transactions = d.transactions || [];
		} catch (e) { showToast(e instanceof Error ? e.message : '加载失败', 'error'); }
		finally { loading = false; }
	}

	async function onCheckoutComplete(res) {
		try {
			const r = await api('/api/wallet/verify', { method: 'POST', body: JSON.stringify({ checkoutId: res?.checkoutId }) });
			const d = await r.json();
			if (d?.ok) { showToast('充值成功，已入账 5000 豆', 'success'); load(); }
			else { showToast('支付确认中，请稍后刷新查看余额', 'error'); load(); }
		} catch { showToast('支付确认失败，请稍后刷新', 'error'); }
	}

	async function recharge() {
		if (charging) return;
		charging = true;
		try {
			const r = await api('/api/wallet/create-checkout', { method: 'POST', body: '{}' });
			const d = await r.json();
			if (!r.ok) throw new Error(d?.error || '创建充值失败');
			// 嵌入式结账（同页弹窗，不跳转）
			const { openCheckout } = await import('@creem_io/svelte');
			openCheckout({ checkoutUrl: d.checkoutUrl, onComplete: onCheckoutComplete });
		} catch (e) { showToast(e instanceof Error ? e.message : '创建充值失败', 'error'); }
		finally { charging = false; }
	}

	/** @param {any} ts */
	function fmtTime(ts) {
		const n = Number(ts);
		if (!Number.isFinite(n)) return '—';
		return new Date(n).toLocaleString('zh-CN', { hour12: false });
	}

	onMount(async () => { if (await requireAuth()) load(); });
</script>

<div class="container mx-auto max-w-3xl px-5 py-12">
	<div class="mb-8 text-center">
		<h1 class="text-3xl font-bold tracking-tight">钱包</h1>
		<p class="mt-2 text-muted-foreground">e豆余额 · 1 美元 = 1000 豆，豆跨月累积</p>
	</div>

	<!-- 余额卡 -->
	<div class="mb-6 rounded-xl border p-6 text-center">
		<div class="text-sm text-muted-foreground">当前余额</div>
		<div class="mt-1 text-5xl font-bold">{balance.toLocaleString()}<span class="ml-2 text-lg font-normal text-muted-foreground">豆</span></div>
		<div class="mt-2 text-xs text-muted-foreground">累计充值 {totalCharged.toLocaleString()} 豆</div>
		<button type="button" class="mt-5 rounded-lg bg-primary px-8 py-3 text-sm font-medium text-primary-foreground disabled:opacity-60" onclick={recharge} disabled={charging}>
			{charging ? '正在创建…' : '充值 $5 = 5000 豆'}
		</button>
	</div>

	<!-- 流水 -->
	<div class="rounded-xl border">
		<div class="border-b px-4 py-3 text-sm font-medium">交易流水</div>
		{#if loading}
			<div class="py-10 text-center text-sm text-muted-foreground">加载中…</div>
		{:else if transactions.length === 0}
			<div class="py-10 text-center text-sm text-muted-foreground">暂无流水</div>
		{:else}
			<div class="divide-y">
				{#each transactions as t}
					<div class="flex items-center justify-between px-4 py-3 text-sm">
						<div>
							<div class="font-medium">{TYPE_LABEL[t.type] || t.type}</div>
							<div class="text-xs text-muted-foreground">{t.note || ''}</div>
							<div class="text-xs text-muted-foreground">{fmtTime(t.created_at)}</div>
						</div>
						<div class="text-right">
							<div class="font-medium {t.amount >= 0 ? 'text-green-600' : 'text-destructive'}">{t.amount >= 0 ? '+' : ''}{t.amount.toLocaleString()}</div>
							<div class="text-xs text-muted-foreground">余额 {t.balance_after.toLocaleString()}</div>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<p class="mt-6 text-center text-xs text-muted-foreground">余额可退（未消费部分）。退款请通过工单/反馈提交申请。</p>
</div>
