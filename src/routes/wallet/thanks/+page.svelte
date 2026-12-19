<script>
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { api } from '$lib/api';
	import { requireAuth } from '$lib/auth-guard';

	let status = $state('loading'); // loading | ok | fail
	let balance = $state(0);

	onMount(async () => {
		if (!(await requireAuth())) return;
		const checkoutId = page.url.searchParams.get('checkout_id');
		if (!checkoutId) { status = 'fail'; return; }
		try {
			const r = await api('/api/wallet/verify', { method: 'POST', body: JSON.stringify({ checkoutId }) });
			const d = await r.json();
			if (d?.ok) { status = 'ok'; balance = d.balance || 0; }
			else { status = 'fail'; }
		} catch { status = 'fail'; }
	});
</script>

<div class="container mx-auto max-w-lg px-5 py-20 text-center">
	{#if status === 'loading'}
		<h1 class="text-2xl font-bold">正在确认支付…</h1>
		<p class="mt-2 text-muted-foreground">请稍候，正在核实您的充值状态</p>
	{:else if status === 'ok'}
		<div class="text-5xl">🎉</div>
		<h1 class="mt-4 text-2xl font-bold">充值成功，感谢支持！</h1>
		<p class="mt-2 text-muted-foreground">已入账 5000 豆</p>
		<div class="mt-4 text-4xl font-bold">{balance.toLocaleString()}<span class="ml-1 text-base font-normal text-muted-foreground">豆</span></div>
		<div class="mt-6 flex justify-center gap-3">
			<a href="/wallet" class="rounded-lg bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground">查看钱包</a>
			<a href="/" class="rounded-lg border px-6 py-2.5 text-sm font-medium hover:bg-muted">返回首页</a>
		</div>
	{:else}
		<div class="text-5xl">⚠️</div>
		<h1 class="mt-4 text-2xl font-bold">支付确认失败</h1>
		<p class="mt-2 text-muted-foreground">如已扣款请稍后刷新重试，或通过工单/反馈联系我们</p>
		<div class="mt-6 flex justify-center gap-3">
			<a href="/wallet" class="rounded-lg bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground">返回钱包</a>
			<a href="/feedback" class="rounded-lg border px-6 py-2.5 text-sm font-medium hover:bg-muted">提交工单</a>
		</div>
	{/if}
</div>
