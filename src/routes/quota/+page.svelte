<script>
	import { onMount } from 'svelte';
	import { api } from '$lib/api';
	import { isLoggedIn } from '$lib/stores/auth';

	let data = $state(null);
	let loading = $state(true);
	let error = $state('');

	async function load() {
		loading = true; error = '';
		try {
			const r = await api('/api/quota');
			const d = await r.json();
			if (!r.ok) throw new Error(d?.error || '加载失败');
			data = d;
		} catch (e) { error = e instanceof Error ? e.message : '加载失败'; }
		finally { loading = false; }
	}

	onMount(load);

	function pct(used, pool) { return Math.min(100, Math.round((used / pool) * 100)); }
</script>

<div class="container mx-auto max-w-2xl px-5 py-12">
	<div class="mb-8 text-center">
		<h1 class="text-3xl font-bold tracking-tight">上传配额</h1>
		<p class="mt-2 text-muted-foreground">每人每月前 100 张免费 · 全平台每月前 5000 张免费 · 超出 1 豆/张</p>
	</div>

	{#if loading}
		<div class="py-16 text-center text-muted-foreground">加载中…</div>
	{:else if error}
		<div class="py-16 text-center text-destructive">{error}</div>
	{:else if data}
		<div class="space-y-6">
			<!-- 全平台免费池 -->
			<div class="rounded-xl border p-6">
				<div class="mb-2 flex items-center justify-between text-sm">
					<span class="font-medium">全平台本月免费池</span>
					<span class="text-muted-foreground">剩余 {data.platformRemaining.toLocaleString()} / {data.platformPool.toLocaleString()} 张</span>
				</div>
				<div class="h-3 w-full overflow-hidden rounded-full bg-secondary">
					<div class="h-full rounded-full {data.platformRemaining <= 500 ? 'bg-destructive' : 'bg-primary'}" style="width:{pct(data.platformUsed, data.platformPool)}%"></div>
				</div>
				<p class="mt-3 text-xs text-muted-foreground">
					已用 {data.platformUsed.toLocaleString()} 张
					{#if data.platformRemaining <= 500}
						<span class="ml-1 font-medium text-destructive">⚠️ 免费池即将用完</span>
					{/if}
				</p>
			</div>

			<!-- 个人免费额度 -->
			<div class="rounded-xl border p-6">
				<div class="mb-2 flex items-center justify-between text-sm">
					<span class="font-medium">我的本月免费额度</span>
					{#if data.userUsed === null}
						<span class="text-muted-foreground">登录后查看</span>
					{:else}
						<span class="text-muted-foreground">剩余 {data.userRemaining.toLocaleString()} / {data.perUserFree.toLocaleString()} 张</span>
					{/if}
				</div>
				{#if data.userUsed !== null}
					<div class="h-3 w-full overflow-hidden rounded-full bg-secondary">
						<div class="h-full rounded-full bg-primary" style="width:{pct(data.userUsed, data.perUserFree)}%"></div>
					</div>
					<p class="mt-3 text-xs text-muted-foreground">已用 {data.userUsed.toLocaleString()} 张（本月）</p>
				{/if}
			</div>

			<p class="text-center text-xs text-muted-foreground">
				超出免费额度后按 1 豆/张 计费。余额不足请先到 <a href="/wallet" class="text-primary">钱包</a> 充值。
			</p>
		</div>
	{/if}
</div>
