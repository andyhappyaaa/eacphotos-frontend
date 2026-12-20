<script>
	import { onMount, onDestroy } from 'svelte';
	import { get } from 'svelte/store';
	import { api } from '$lib/api';
	import { flightsQuery, setConfirmHandler } from '$lib/flights';
	import { t } from '$lib/stores/i18n';
	import { isLoggedIn, isReviewer, waitForAuth } from '$lib/stores/auth';
	import FlightMap from '$lib/components/FlightMap.svelte';
	import FlightDetail from '$lib/components/FlightDetail.svelte';
	import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import Turnstile from '$lib/components/Turnstile.svelte';
	import { openLoginPopup } from '$lib/popup-login';

	let activeTab = $state('map');
	let loading = $state(false);
	let error = $state('');
	/** @type {Array<Record<string, any>>} */
	let flights = $state([]);
	/** @type {Array<Record<string, any>>} */
	let delays = $state([]);
	let listSearch = $state('');
	let delaySearch = $state('');
	let infoQuery = $state(null);
	let infoInput = $state('');

	// 登录门控
	let showLogin = $state(false);

	// 扣豆确认
	let showConfirm = $state(false);
	let confirmInfo = $state(null); // { cost, platformRemaining, resolve }
	let platformQueryRemaining = $state(null);
	let platformQueryFreeRemaining = $state(null);
	let mapToken = $state('');
	let showMapCaptcha = $state(false);

	// 详情弹窗
	let detailFlight = $state(null);
	let showDetail = $state(false);

	// 跟踪
	const TRACK_KEY = 'eac_tracked_flights';
	let tracked = $state(/** @type {Record<string, any>} */ ({}));
	let trackInput = $state('');
	let notifEnabled = $state(false);
	let trackTimer = null;

	const tabs = [
		{ id: 'map', key: 'flights.tab.map' },
		{ id: 'list', key: 'flights.tab.list' },
		{ id: 'delays', key: 'flights.tab.delays' },
		{ id: 'info', key: 'flights.tab.info' },
		{ id: 'tracking', key: 'flights.tab.tracking' },
	];

	function loggedIn() { return get(isLoggedIn) || get(isReviewer); }

	/** @param {any} d */
	function unwrap(d) {
		if (Array.isArray(d?.response)) return d.response;
		if (d?.response && !Array.isArray(d.response)) return [d.response];
		return [];
	}

	async function loadFlights() {
		loading = true; error = '';
		try {
			let p = '/api/flights/flights?limit=100';
			if (mapToken) p += '&cf_turnstile=' + encodeURIComponent(mapToken);
			const d = await flightsQuery(p, { noRedirect: true });
			flights = unwrap(d);
		} catch (e) { if (!e?.cancelled) error = e instanceof Error ? e.message : 'failed'; }
		finally { loading = false; mapToken = ''; }
	}

	function ensureMap() {
		if (loggedIn()) { showMapCaptcha = false; loadFlights(); return; }
		if (!mapToken) { showMapCaptcha = true; return; }
		showMapCaptcha = false;
		loadFlights();
	}

	function onCaptchaSuccess(tk) {
		mapToken = tk;
		showMapCaptcha = false;
		loadFlights();
	}

	async function loadDelays() {
		loading = true; error = '';
		try {
			const d = await flightsQuery('/api/flights/delays?delay=30&type=departures', { noRedirect: true });
			delays = unwrap(d);
		} catch (e) { if (!e?.cancelled) error = e instanceof Error ? e.message : 'failed'; }
		finally { loading = false; }
	}

	async function loadQueryQuota() {
		try {
			const r = await api('/api/quota');
			const d = await r.json();
			if (r.ok) {
				platformQueryRemaining = d?.query?.platformRemaining ?? null;
				platformQueryFreeRemaining = d?.query?.platformFreeRemaining ?? null;
			}
		} catch { /* ignore */ }
	}

	function confirmYes() { showConfirm = false; confirmInfo?.resolve(true); }
	function confirmNo() { showConfirm = false; confirmInfo?.resolve(false); }

	function searchInfo() {
		const q = infoInput.trim().toUpperCase();
		if (!q) return;
		infoQuery = { flight_iata: q };
	}

	function openDetail(f) { detailFlight = f; showDetail = true; }

	/** @param {string} id */
	function switchTab(id) {
		if (id !== 'map' && !loggedIn()) { showLogin = true; return; }
		activeTab = id;
		error = '';
		if (id === 'map') ensureMap();
		else if (id === 'list') loadFlights();
		else if (id === 'delays') loadDelays();
	}

	// 过滤（客户端搜索）
	const filteredFlights = $derived(flights.filter((f) => {
		if (!listSearch.trim()) return true;
		const s = listSearch.trim().toUpperCase();
		return [f.flight_iata, f.flight_icao, f.dep_iata, f.arr_iata, f.airline_iata, f.reg_number].some((v) => String(v || '').toUpperCase().includes(s));
	}));
	const filteredDelays = $derived(delays.filter((f) => {
		if (!delaySearch.trim()) return true;
		const s = delaySearch.trim().toUpperCase();
		return [f.flight_iata, f.flight_icao, f.dep_iata, f.arr_iata, f.airline_iata, f.reg_number].some((v) => String(v || '').toUpperCase().includes(s));
	}));

	// ── 跟踪 ──
	function loadTracked() { try { tracked = JSON.parse(localStorage.getItem(TRACK_KEY) || '{}'); } catch { tracked = {}; } }
	function saveTracked() { try { localStorage.setItem(TRACK_KEY, JSON.stringify(tracked)); } catch {} }
	function addTrack() {
		const q = trackInput.trim().toUpperCase();
		if (!q) return;
		tracked[q] = { flight_iata: q, status: 'unknown' };
		saveTracked(); trackInput = '';
	}
	function removeTrack(key) { delete tracked[key]; saveTracked(); }

	async function enableNotif() {
		if (!('Notification' in window)) { alert('浏览器不支持通知'); return; }
		const p = await Notification.requestPermission();
		notifEnabled = p === 'granted';
		if (!notifEnabled) alert('未授权通知');
	}

	async function pollTracked() {
		for (const key of Object.keys(tracked)) {
			try {
				const d = await flightsQuery(`/api/flights/flight?flight_iata=${encodeURIComponent(key)}`, { noRedirect: true });
				const list = unwrap(d);
				const cur = list[0];
				if (!cur) continue;
				const prev = tracked[key];
				if (prev.status !== 'unknown' && prev.status !== cur.status) {
					const st = cur.status || 'updated';
					if (notifEnabled) new Notification(`${key} ${st}`, { body: `${cur.dep_iata || ''} → ${cur.arr_iata || ''}` });
				}
				tracked[key] = { flight_iata: key, status: cur.status || 'unknown', dep_iata: cur.dep_iata, arr_iata: cur.arr_iata };
			} catch { /* ignore */ }
		}
		saveTracked();
	}

	onMount(async () => {
		setConfirmHandler((cost, platformRemaining) => new Promise((resolve) => {
			confirmInfo = { cost, platformRemaining, resolve };
			showConfirm = true;
		}));
		await waitForAuth();
		loadTracked();
		ensureMap();
		loadQueryQuota();
	});

	onDestroy(() => { if (trackTimer) clearInterval(trackTimer); });

	function startTracking() {
		if (trackTimer) clearInterval(trackTimer);
		trackTimer = setInterval(pollTracked, 60000);
		pollTracked();
	}
</script>

<div class="container mx-auto max-w-[1200px] px-5 py-8">
	<div class="mb-8 text-center">
		<h1 class="text-3xl font-bold tracking-tight">{$t('flights.title')}</h1>
		<p class="mt-2 text-muted-foreground">{$t('flights.subtitle')}</p>
		{#if platformQueryRemaining !== null}
			<p class="mt-2 text-xs text-muted-foreground">全平台本月剩余 {platformQueryRemaining.toLocaleString()} 次 · 免费池剩余 {platformQueryFreeRemaining?.toLocaleString() ?? 0} 次 · 每人每月前 10 次免费，之后 5 豆/次</p>
		{/if}
	</div>

	<!-- 标签页 -->
	<div class="mb-6 flex flex-wrap justify-center gap-2">
		{#each tabs as tab}
			<button
				type="button"
				class="rounded-lg px-4 py-2 text-sm font-medium transition-colors {activeTab === tab.id ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted'}"
				onclick={() => switchTab(tab.id)}
			>{$t(tab.key)}</button>
		{/each}
	</div>

	{#if loading}
		<div class="py-16 text-center text-muted-foreground">{$t('flights.loading')}</div>
	{:else if error}
		<div class="py-16 text-center text-destructive">{$t('flights.error')}：{error}</div>
	{:else}
		<!-- 航班地图 -->
		{#if activeTab === 'map'}
			{#if showMapCaptcha}
				<div class="mx-auto max-w-md rounded-xl border p-6">
					<p class="mb-3 text-center text-sm text-muted-foreground">查看航班地图需完成人机验证</p>
					<Turnstile onSuccess={onCaptchaSuccess} />
				</div>
			{:else}
				<FlightMap flights={flights} />
				<div class="mt-3 text-center text-xs text-muted-foreground">{$t('flights.live')} · {flights.length} 架</div>
			{/if}

		<!-- 航班列表 -->
		{:else if activeTab === 'list'}
			<div class="mb-4">
				<input type="text" bind:value={listSearch} placeholder="搜索航班号 / 机场 / 注册号…" class="h-9 w-full max-w-sm rounded-lg border bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
			</div>
			{#if filteredFlights.length === 0}
				<div class="py-16 text-center text-muted-foreground">{$t('flights.empty')}</div>
			{:else}
				<div class="overflow-x-auto rounded-xl border">
					<table class="w-full text-sm">
						<thead class="bg-secondary/50 text-left">
							<tr>
								<th class="px-3 py-2">{$t('flights.flight')}</th>
								<th class="px-3 py-2">{$t('flights.airline')}</th>
								<th class="px-3 py-2">{$t('flights.departure')}</th>
								<th class="px-3 py-2">{$t('flights.arrival')}</th>
								<th class="px-3 py-2">{$t('flights.status')}</th>
								<th class="px-3 py-2">{$t('flights.aircraft')}</th>
							</tr>
						</thead>
						<tbody>
							{#each filteredFlights as f}
								<tr class="cursor-pointer border-t hover:bg-secondary/40" onclick={() => openDetail(f)}>
									<td class="px-3 py-2 font-medium">{f.flight_iata || f.flight_icao || '—'}</td>
									<td class="px-3 py-2">{f.airline_iata || '—'}</td>
									<td class="px-3 py-2">{f.dep_iata || '—'}</td>
									<td class="px-3 py-2">{f.arr_iata || '—'}</td>
									<td class="px-3 py-2">{f.status || '—'}</td>
									<td class="px-3 py-2">{f.aircraft_icao || '—'}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}

		<!-- 航班延误 -->
		{:else if activeTab === 'delays'}
			<div class="mb-4">
				<input type="text" bind:value={delaySearch} placeholder="搜索航班号 / 机场 / 注册号…" class="h-9 w-full max-w-sm rounded-lg border bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
			</div>
			{#if filteredDelays.length === 0}
				<div class="py-16 text-center text-muted-foreground">{$t('flights.empty')}</div>
			{:else}
				<div class="overflow-x-auto rounded-xl border">
					<table class="w-full text-sm">
						<thead class="bg-secondary/50 text-left">
							<tr>
								<th class="px-3 py-2">{$t('flights.flight')}</th>
								<th class="px-3 py-2">{$t('flights.departure')}</th>
								<th class="px-3 py-2">{$t('flights.arrival')}</th>
								<th class="px-3 py-2">{$t('flights.delay')}</th>
								<th class="px-3 py-2">{$t('flights.status')}</th>
							</tr>
						</thead>
						<tbody>
							{#each filteredDelays as f}
								<tr class="cursor-pointer border-t hover:bg-secondary/40" onclick={() => openDetail(f)}>
									<td class="px-3 py-2 font-medium">{f.flight_iata || f.flight_icao || '—'}</td>
									<td class="px-3 py-2">{f.dep_iata || '—'}</td>
									<td class="px-3 py-2">{f.arr_iata || '—'}</td>
									<td class="px-3 py-2 text-amber-600">{f.delayed ?? f.dep_delayed ?? '—'} min</td>
									<td class="px-3 py-2">{f.status || '—'}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}

		<!-- 航班信息 -->
		{:else if activeTab === 'info'}
			<div class="mb-4 flex gap-2">
				<input type="text" bind:value={infoInput} placeholder={$t('flights.searchPlaceholder')} class="h-9 flex-1 rounded-lg border bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" onkeydown={(e) => { if (e.key === 'Enter') searchInfo(); }} />
				<button type="button" class="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" onclick={searchInfo}>{$t('flights.search')}</button>
			</div>
			{#if infoQuery}
				<FlightDetail flight={infoQuery} />
			{:else}
				<div class="py-16 text-center text-muted-foreground">{$t('flights.empty')}</div>
			{/if}

		<!-- 航班跟踪 -->
		{:else if activeTab === 'tracking'}
			<div class="space-y-4">
				<div class="flex flex-wrap items-center gap-2">
					<input type="text" bind:value={trackInput} placeholder="输入航班号（如 CA981）" class="h-9 flex-1 max-w-xs rounded-lg border bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" onkeydown={(e) => { if (e.key === 'Enter') addTrack(); }} />
					<Button size="sm" onclick={addTrack}>跟踪</Button>
					<Button size="sm" variant="outline" onclick={enableNotif}>{notifEnabled ? '✅ 提醒已开启' : '🔔 开启浏览器提醒'}</Button>
					<Button size="sm" variant="outline" onclick={startTracking}>开始轮询</Button>
				</div>
				{#if Object.keys(tracked).length === 0}
					<div class="py-16 text-center text-muted-foreground">尚未跟踪任何航班</div>
				{:else}
					<div class="space-y-2">
						{#each Object.entries(tracked) as [key, tr]}
							<div class="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
								<div>
									<span class="font-medium">{key}</span>
									<span class="ml-2 text-muted-foreground">{tr.dep_iata || '—'} → {tr.arr_iata || '—'}</span>
								</div>
								<div class="flex items-center gap-3">
									<span class="text-xs text-muted-foreground">{tr.status}</span>
									<button type="button" class="text-destructive" onclick={() => removeTrack(key)} aria-label="移除">×</button>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	{/if}
</div>

<!-- 详情弹窗 -->
<Dialog bind:open={showDetail}>
	<DialogContent class="max-h-[85vh] max-w-[560px] overflow-y-auto">
		<DialogHeader>
			<DialogTitle>{detailFlight?.flight_iata || detailFlight?.flight_icao || '航班'} · {detailFlight?.dep_iata || ''} → {detailFlight?.arr_iata || ''}</DialogTitle>
		</DialogHeader>
		{#if detailFlight}
			<FlightDetail flight={detailFlight} />
		{/if}
	</DialogContent>
</Dialog>

<!-- 登录弹窗 -->
<Dialog bind:open={showLogin}>
	<DialogContent class="max-w-[400px]">
		<DialogHeader>
			<DialogTitle>登录后即可使用</DialogTitle>
			<DialogDescription>登录 eac 账号后即可查看航班列表、延误、信息与跟踪</DialogDescription>
		</DialogHeader>
		<div class="mt-2 flex flex-col gap-2">
			<Button onclick={() => { showLogin = false; openLoginPopup('/flights'); }} class="w-full">通过 OAuth 登录 eac 账号</Button>
		</div>
	</DialogContent>
</Dialog>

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
