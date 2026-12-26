<script>
	import { onMount } from 'svelte';
	import { get } from 'svelte/store';
	import { flightsQuery, setConfirmHandler } from '$lib/flights';
	import { isLoggedIn, waitForAuth } from '$lib/stores/auth';
	import FlightDetail from '$lib/components/FlightDetail.svelte';
	import FlightRouteMap from '$lib/components/FlightRouteMap.svelte';
	import { openLoginPopup } from '$lib/popup-login';
	import { Button } from '$lib/components/ui/button';
	import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '$lib/components/ui/dialog';

	let flight = $state(null);
	let info = $state(null);
	let loading = $state(true);
	let error = $state('');
	let needLogin = $state(false);
	let showConfirm = $state(false);
	let confirmInfo = $state(null);

	function confirmYes() { showConfirm = false; confirmInfo?.resolve(true); }
	function confirmNo() { showConfirm = false; confirmInfo?.resolve(false); }

	function readFlight() {
		const u = new URLSearchParams(window.location.search);
		const f = {
			flight_iata: (u.get('flight_iata') || '').trim().toUpperCase(),
			flight_icao: (u.get('flight_icao') || '').trim().toUpperCase(),
			reg_number: (u.get('reg_number') || '').trim().toUpperCase()
		};
		return (f.flight_iata || f.flight_icao || f.reg_number) ? f : null;
	}

	async function load() {
		const f = readFlight();
		if (!f) { error = '缺少航班号或注册号'; loading = false; return; }
		flight = f;
		const q = new URLSearchParams();
		if (f.flight_iata) q.set('flight_iata', f.flight_iata);
		if (f.flight_icao) q.set('flight_icao', f.flight_icao);
		if (f.reg_number) q.set('reg_number', f.reg_number);
		try {
			const d = await flightsQuery(`/api/flights/info?${q.toString()}`, { noRedirect: true });
			info = d;
		} catch (e) { error = e instanceof Error ? e.message : '查询失败'; }
		finally { loading = false; }
	}

	onMount(async () => {
		setConfirmHandler((cost, platformRemaining) => new Promise((resolve) => {
			confirmInfo = { cost, platformRemaining, resolve };
			showConfirm = true;
		}));
		await waitForAuth();
		if (get(isLoggedIn)) load();
		else needLogin = true;
	});
</script>

<div class="container mx-auto max-w-4xl px-5 py-8">
	<div class="mb-6 flex items-center justify-between">
		<a href="/flights" class="text-sm text-muted-foreground hover:text-foreground">← 返回航班</a>
		<h1 class="text-2xl font-bold tracking-tight">航班详情</h1>
		<span class="w-16"></span>
	</div>

	{#if needLogin}
		<div class="mx-auto max-w-md rounded-xl border p-8 text-center">
			<p class="mb-4 text-sm text-muted-foreground">登录后查看航班详情与航线轨迹</p>
			<Button onclick={() => openLoginPopup('/flights/detail' + window.location.search)} class="w-full">通过 OAuth 登录 eac 账号</Button>
		</div>
	{:else if loading}
		<div class="py-16 text-center text-muted-foreground">加载中…</div>
	{:else if error}
		<div class="py-16 text-center text-destructive">{error}</div>
	{:else}
		<!-- 航线轨迹地图 -->
		<FlightRouteMap {info} />
		<div class="mt-6 rounded-xl border p-4">
			<FlightDetail flight={flight} preloadedInfo={info} showDetailLink={false} />
		</div>
	{/if}
</div>

<!-- 扣豆确认弹窗 -->
<Dialog bind:open={showConfirm}>
	<DialogContent class="max-w-[400px]">
		<DialogHeader>
			<DialogTitle>本次查询将扣豆</DialogTitle>
			<DialogDescription>本次查询将扣除 {confirmInfo?.cost ?? 5} 豆，全平台本月剩余 {confirmInfo?.platformRemaining ?? 0} 次</DialogDescription>
		</DialogHeader>
		<div class="mt-2 flex gap-2">
			<Button variant="outline" class="flex-1" onclick={confirmNo}>取消</Button>
			<Button class="flex-1" onclick={confirmYes}>确认扣豆</Button>
		</div>
	</DialogContent>
</Dialog>
