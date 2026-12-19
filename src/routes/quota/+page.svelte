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

	function pct(used, pool) { return pool > 0 ? Math.min(100, Math.round((used / pool) * 100)) : 0; }
	function warn(remaining) { return remaining <= 500; }
</script>

<div class="container mx-auto max-w-2xl px-5 py-12">
	<div class="mb-8 text-center">
		<h1 class="text-3xl font-bold tracking-tight">配额与用量</h1>
		<p class="mt-2 text-muted-foreground">每人每月前 20 张上传 / 前 10 次查询免费，超出后计豆</p>
	</div>

	{#if loading}
		<div class="py-16 text-center text-muted-foreground">加载中…</div>
	{:else if error}
		<div class="py-16 text-center text-destructive">{error}</div>
	{:else if data}
		<div class="space-y-6">
			<!-- ── 上传 ── -->
			<h2 class="text-lg font-semibold">📤 上传配额</h2>

			<!-- 全平台免费池 -->
			<div class="rounded-xl border p-6">
				<div class="mb-2 flex items-center justify-between text-sm">
					<span class="font-medium">全平台本月免费上传池</span>
					<span class="text-muted-foreground">剩余 {data.platformFreeRemaining.toLocaleString()} / {data.platformFreePool.toLocaleString()} 张</span>
				</div>
				<div class="h-3 w-full overflow-hidden rounded-full bg-secondary">
					<div class="h-full rounded-full {warn(data.platformFreeRemaining) ? 'bg-destructive' : 'bg-primary'}" style="width:{pct(data.platformFreeUsed, data.platformFreePool)}%"></div>
				</div>
				<p class="mt-3 text-xs text-muted-foreground">
					免费池已用 {data.platformFreeUsed.toLocaleString()} 张，全平台本月总上传 {data.platformUsed.toLocaleString()} / {data.platformCap.toLocaleString()} 张（硬上限）
					{#if warn(data.platformFreeRemaining)}
						<span class="ml-1 font-medium text-destructive">⚠️ 免费池即将用完</span>
					{/if}
				</p>
			</div>

			<!-- 个人免费额度 -->
			<div class="rounded-xl border p-6">
				<div class="mb-2 flex items-center justify-between text-sm">
					<span class="font-medium">我的本月免费上传额度</span>
					{#if data.userFreeUsed === null}
						<span class="text-muted-foreground">登录后查看</span>
					{:else}
						<span class="text-muted-foreground">剩余 {data.userRemaining.toLocaleString()} / {data.perUserFree.toLocaleString()} 张</span>
					{/if}
				</div>
				{#if data.userFreeUsed !== null}
					<div class="h-3 w-full overflow-hidden rounded-full bg-secondary">
						<div class="h-full rounded-full bg-primary" style="width:{pct(data.userFreeUsed, data.perUserFree)}%"></div>
					</div>
					<p class="mt-3 text-xs text-muted-foreground">本月已免费上传 {data.userFreeUsed.toLocaleString()} 张</p>
				{/if}
			</div>

			<!-- ── 查询 ── -->
			<h2 class="text-lg font-semibold">✈️ 查询配额（航班 / AirLabs）</h2>

			<!-- 全平台查询 -->
			<div class="rounded-xl border p-6">
				<div class="mb-2 flex items-center justify-between text-sm">
					<span class="font-medium">全平台本月查询</span>
					<span class="text-muted-foreground">剩余 {data.query.platformRemaining.toLocaleString()} / {data.query.platformCap.toLocaleString()} 次（硬上限）</span>
				</div>
				<div class="h-3 w-full overflow-hidden rounded-full bg-secondary">
					<div class="h-full rounded-full {warn(data.query.platformRemaining) ? 'bg-destructive' : 'bg-primary'}" style="width:{pct(data.query.platformUsed, data.query.platformCap)}%"></div>
				</div>
				<p class="mt-3 text-xs text-muted-foreground">
					免费池剩余 {data.query.platformFreeRemaining.toLocaleString()} / {data.query.platformFreePool.toLocaleString()} 次 · 超出免费额度每次 {data.query.costBeans} 豆
				</p>
			</div>

			<!-- 个人查询免费额度 -->
			<div class="rounded-xl border p-6">
				<div class="mb-2 flex items-center justify-between text-sm">
					<span class="font-medium">我的本月免费查询额度</span>
					{#if data.query.userFreeUsed === null}
						<span class="text-muted-foreground">登录后查看</span>
					{:else}
						<span class="text-muted-foreground">剩余 {data.query.userRemaining.toLocaleString()} / {data.query.perUserFree.toLocaleString()} 次</span>
					{/if}
				</div>
				{#if data.query.userFreeUsed !== null}
					<div class="h-3 w-full overflow-hidden rounded-full bg-secondary">
						<div class="h-full rounded-full bg-primary" style="width:{pct(data.query.userFreeUsed, data.query.perUserFree)}%"></div>
					</div>
					<p class="mt-3 text-xs text-muted-foreground">本月已免费查询 {data.query.userFreeUsed.toLocaleString()} 次</p>
				{/if}
			</div>

			<p class="text-center text-xs text-muted-foreground">
				超出免费额度后：上传 1 豆/张、查询 5 豆/次。余额不足请先到 <a href="/wallet" class="text-primary">钱包</a> 充值。
			</p>
		</div>
	{/if}
</div>
