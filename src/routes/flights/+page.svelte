<script>
	import { onMount } from 'svelte';
	import { api } from '$lib/api';
	import { t } from '$lib/stores/i18n';
	import FlightMap from '$lib/components/FlightMap.svelte';

	let activeTab = $state('map');
	let loading = $state(false);
	let error = $state('');
	/** @type {Array<Record<string, any>>} */
	let flights = $state([]);
	/** @type {Array<Record<string, any>>} */
	let delays = $state([]);
	/** @type {Record<string, any> | null} */
	let flightInfo = $state(null);
	/** @type {Array<Record<string, any>>} */
	let fleet = $state([]);
	/** @type {Array<Record<string, any>>} */
	let airlines = $state([]);
	let query = $state('');

	const tabs = [
		{ id: 'map', key: 'flights.tab.map' },
		{ id: 'list', key: 'flights.tab.list' },
		{ id: 'delays', key: 'flights.tab.delays' },
		{ id: 'info', key: 'flights.tab.info' },
		{ id: 'fleet', key: 'flights.tab.fleet' },
		{ id: 'tracking', key: 'flights.tab.tracking' },
	];

	/** @param {any} d */
	function unwrap(d) {
		if (Array.isArray(d?.response)) return d.response;
		if (d?.response && !Array.isArray(d.response)) return [d.response];
		return [];
	}

	async function loadFlights() {
		loading = true; error = '';
		try {
			const r = await api('/api/flights/flights?limit=100', { bypassSession: true, noRedirect: true });
			const d = await r.json();
			if (!r.ok) throw new Error(d?.error || 'failed');
			flights = unwrap(d);
		} catch (e) { error = e instanceof Error ? e.message : 'failed'; }
		finally { loading = false; }
	}

	async function loadDelays() {
		loading = true; error = '';
		try {
			const r = await api('/api/flights/delays?delay=30&type=departures', { bypassSession: true, noRedirect: true });
			const d = await r.json();
			if (!r.ok) throw new Error(d?.error || 'failed');
			delays = unwrap(d);
		} catch (e) { error = e instanceof Error ? e.message : 'failed'; }
		finally { loading = false; }
	}

	async function loadFlightInfo() {
		if (!query.trim()) return;
		loading = true; error = ''; flightInfo = null;
		try {
			const r = await api(`/api/flights/flight?flight_iata=${encodeURIComponent(query.trim().toUpperCase())}`, { bypassSession: true, noRedirect: true });
			const d = await r.json();
			if (!r.ok) throw new Error(d?.error || 'failed');
			const list = unwrap(d);
			flightInfo = list[0] || null;
			if (!flightInfo) error = '未找到该航班';
		} catch (e) { error = e instanceof Error ? e.message : 'failed'; }
		finally { loading = false; }
	}

	async function loadFleet() {
		if (!query.trim()) return;
		loading = true; error = '';
		try {
			const r = await api(`/api/flights/fleets?airline_iata=${encodeURIComponent(query.trim().toUpperCase())}`, { bypassSession: true, noRedirect: true });
			const d = await r.json();
			if (!r.ok) throw new Error(d?.error || 'failed');
			fleet = unwrap(d);
		} catch (e) { error = e instanceof Error ? e.message : 'failed'; }
		finally { loading = false; }
	}

	async function loadAirlines() {
		loading = true; error = '';
		try {
			const r = await api('/api/flights/airlines', { bypassSession: true, noRedirect: true });
			const d = await r.json();
			if (!r.ok) throw new Error(d?.error || 'failed');
			airlines = unwrap(d);
		} catch (e) { error = e instanceof Error ? e.message : 'failed'; }
		finally { loading = false; }
	}

	/** @param {string} id */
	function switchTab(id) {
		activeTab = id;
		error = '';
		if (id === 'map' || id === 'list' || id === 'tracking') loadFlights();
		else if (id === 'delays') loadDelays();
		else if (id === 'fleet') loadAirlines();
	}

	// 初始加载（仅在浏览器端执行，SSR 不调 fetch）
	onMount(() => { loadFlights(); });

	/** @param {any} v @param {string} [unit] */
	function fmt(v, unit = '') {
		if (v === null || v === undefined || v === '') return '—';
		return String(v) + (unit ? ' ' + unit : '');
	}
</script>

<div class="container mx-auto max-w-[1200px] px-5 py-8">
	<div class="mb-8 text-center">
		<h1 class="text-3xl font-bold tracking-tight">{$t('flights.title')}</h1>
		<p class="mt-2 text-muted-foreground">{$t('flights.subtitle')}</p>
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
			<FlightMap flights={flights} />
			<div class="mt-3 text-center text-xs text-muted-foreground">{$t('flights.live')} · {flights.length} 架</div>

		<!-- 航班列表 -->
		{:else if activeTab === 'list'}
			{#if flights.length === 0}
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
							{#each flights as f}
								<tr class="border-t">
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
			{#if delays.length === 0}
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
							{#each delays as f}
								<tr class="border-t">
									<td class="px-3 py-2 font-medium">{f.flight_iata || f.flight_icao || '—'}</td>
									<td class="px-3 py-2">{f.dep_iata || '—'}</td>
									<td class="px-3 py-2">{f.arr_iata || '—'}</td>
									<td class="px-3 py-2 text-amber-600">{fmt(f.delayed ?? f.dep_delayed, 'min')}</td>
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
				<input type="text" bind:value={query} placeholder={$t('flights.searchPlaceholder')} class="h-9 flex-1 rounded-lg border bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" onkeydown={(e) => { if (e.key === 'Enter') loadFlightInfo(); }} />
				<button type="button" class="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" onclick={loadFlightInfo}>{$t('flights.search')}</button>
			</div>
			{#if flightInfo}
				<div class="grid gap-2 rounded-xl border p-4 text-sm sm:grid-cols-2">
					<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{$t('flights.flight')}</span><span class="font-medium">{fmt(flightInfo.flight_iata || flightInfo.flight_icao)}</span></div>
					<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{$t('flights.airline')}</span><span class="font-medium">{fmt(flightInfo.airline_iata || flightInfo.airline_icao)}</span></div>
					<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{$t('flights.departure')}</span><span class="font-medium">{fmt(flightInfo.dep_iata)}</span></div>
					<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{$t('flights.arrival')}</span><span class="font-medium">{fmt(flightInfo.arr_iata)}</span></div>
					<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{$t('flights.status')}</span><span class="font-medium">{fmt(flightInfo.status)}</span></div>
					<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{$t('flights.aircraft')}</span><span class="font-medium">{fmt(flightInfo.aircraft_icao || flightInfo.aircraft_iata)}</span></div>
				</div>
			{:else}
				<div class="py-16 text-center text-muted-foreground">{$t('flights.empty')}</div>
			{/if}

		<!-- 航空公司机队 -->
		{:else if activeTab === 'fleet'}
			<div class="mb-4 flex gap-2">
				<input type="text" bind:value={query} placeholder={$t('flights.searchPlaceholder')} class="h-9 flex-1 rounded-lg border bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" onkeydown={(e) => { if (e.key === 'Enter') loadFleet(); }} />
				<button type="button" class="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" onclick={loadFleet}>{$t('flights.search')}</button>
			</div>
			{#if fleet.length > 0}
				<div class="overflow-x-auto rounded-xl border">
					<table class="w-full text-sm">
						<thead class="bg-secondary/50 text-left">
							<tr>
								<th class="px-3 py-2">{$t('flights.registration')}</th>
								<th class="px-3 py-2">{$t('flights.model')}</th>
								<th class="px-3 py-2">{$t('flights.manufacturer')}</th>
								<th class="px-3 py-2">MSN</th>
								<th class="px-3 py-2">{$t('flights.icao')}</th>
							</tr>
						</thead>
						<tbody>
							{#each fleet as f}
								<tr class="border-t">
									<td class="px-3 py-2 font-medium">{f.reg_number || '—'}</td>
									<td class="px-3 py-2">{f.model || '—'}</td>
									<td class="px-3 py-2">{f.manufacturer || '—'}</td>
									<td class="px-3 py-2">{f.msn || '—'}</td>
									<td class="px-3 py-2">{f.icao || f.hex || '—'}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<div class="py-16 text-center text-muted-foreground">{$t('flights.empty')}</div>
			{/if}

		<!-- 航班跟踪 -->
		{:else if activeTab === 'tracking'}
			<FlightMap flights={flights} />
			<div class="mt-3 text-center text-xs text-muted-foreground">{$t('flights.live')} · {flights.length} 架</div>
		{/if}
	{/if}
</div>
