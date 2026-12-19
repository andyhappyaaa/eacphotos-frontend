<script>
	import { onMount, onDestroy } from 'svelte';
	import { loadAmapScript } from '$lib/amap';
	import FlightDetail from './FlightDetail.svelte';
	import { Dialog, DialogContent, DialogHeader, DialogTitle } from '$lib/components/ui/dialog';

	/** @type {{ flights?: Array<Record<string, any>> }} */
	let { flights = [] } = $props();

	/** @type {HTMLDivElement | null} */
	let containerEl = $state(null);
	let amapLoaded = $state(false);
	let hasKey = $state(false);
	/** @type {any} */
	let map = null;
	/** @type {any[]} */
	let markers = [];
	let selected = $state(null);
	let showDetail = $state(false);

	// 飞机图标（按航向 dir 旋转的 SVG）
	function planeIcon(f) {
		const dir = Number(f.dir) || 0;
		return `<div style="width:22px;height:22px;transform:rotate(${dir}deg);"><svg viewBox="0 0 24 24" width="22" height="22" fill="#2563eb" stroke="#fff" stroke-width="0.5"><path d="M21.5 15.5 14 13V6.5c0-.8-.4-1.5-1-1.5s-1 .7-1 1.5v6.5L2.5 15.5c-.7.3-1 1-.8 1.7.2.7.9 1.1 1.6 1l4.2-.6V20l-1.5 1v1l3-1 3 1v-1L11 20v-2.4l4.2.6c.7.1 1.4-.3 1.6-1 .2-.7-.1-1.4-.8-1.7z"/></svg></div>`;
	}

	function renderMarkers() {
		if (!map || !window.AMap) return;
		markers.forEach((m) => { try { m.setMap(null); } catch {} });
		markers = [];

		for (const f of flights) {
			const lat = Number(f.lat);
			const lng = Number(f.lng);
			if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
			const marker = new window.AMap.Marker({
				position: [lng, lat],
				content: planeIcon(f),
				offset: new window.AMap.Pixel(-11, -11),
				title: `${f.flight_iata || ''} ${f.dep_iata || ''}→${f.arr_iata || ''}`,
			});
			marker.on('click', () => { selected = f; showDetail = true; });
			marker.setMap(map);
			markers.push(marker);
		}
	}

	onMount(async () => {
		if (!containerEl) return;
		hasKey = Boolean(window.APP_CONFIG?.AMAP_KEY);
		if (!hasKey) return;
		try {
			await loadAmapScript();
			amapLoaded = true;
			await new Promise((r) => setTimeout(r, 0));
			map = new window.AMap.Map(containerEl, { zoom: 3, center: [20, 0], viewMode: '2D' });
			renderMarkers();
		} catch (e) {
			amapLoaded = false;
		}
	});

	// flights 更新时重绘
	$effect(() => {
		flights;
		if (amapLoaded && map) renderMarkers();
	});

	onDestroy(() => {
		markers.forEach((m) => { try { m.setMap(null); } catch {} });
		markers = [];
		try { map?.destroy?.(); } catch {}
		map = null;
	});
</script>

<div class="relative">
	<div bind:this={containerEl} class="h-[420px] w-full overflow-hidden rounded-xl border"></div>
	{#if !hasKey}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
			<span class="rounded bg-background/80 px-3 py-1.5 text-sm text-muted-foreground">未配置高德地图 Key，地图暂不可用</span>
		</div>
	{:else if !amapLoaded}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
			<span class="rounded bg-background/80 px-3 py-1.5 text-sm text-muted-foreground">地图加载中…</span>
		</div>
	{/if}
</div>

<Dialog bind:open={showDetail}>
	<DialogContent class="max-h-[85vh] max-w-[560px] overflow-y-auto">
		<DialogHeader>
			<DialogTitle>{selected?.flight_iata || selected?.flight_icao || '航班'} · {selected?.dep_iata || ''} → {selected?.arr_iata || ''}</DialogTitle>
		</DialogHeader>
		{#if selected}
			<FlightDetail flight={selected} />
		{/if}
	</DialogContent>
</Dialog>
