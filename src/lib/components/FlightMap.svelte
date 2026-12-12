<script>
	import { onMount, onDestroy } from 'svelte';

	/** @type {{ flights?: Array<Record<string, any>> }} */
	let { flights = [] } = $props();

	/** @type {HTMLDivElement | null} */
	let containerEl = $state(null);
	let amapLoaded = $state(false);
	/** @type {any} */
	let map = null;
	/** @type {any[]} */
	let markers = [];

	/** @type {any} */
	const W = window;

	function loadAmapScript() {
		return new Promise((resolve, reject) => {
			if (W.AMap) { resolve(W.AMap); return; }
			const key = String(W.APP_CONFIG?.AMAP_KEY || '').trim();
			if (!key) { reject(new Error('no-key')); return; }
			const jscode = String(W.APP_CONFIG?.AMAP_SECURITY_CODE || '').trim();
			if (jscode) {
				// AMap 2.0 安全密钥，必须在脚本加载前设置
				W._AMapSecurityConfig = { securityJsCode: jscode };
			}
			const ex = document.querySelector('script[src*="webapi.amap.com/maps"]');
			if (ex) { ex.addEventListener('load', () => W.AMap ? resolve(W.AMap) : reject(new Error('load-fail'))); return; }
			const s = document.createElement('script');
			s.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}`;
			s.async = true;
			s.onload = () => W.AMap ? resolve(W.AMap) : reject(new Error('load-fail'));
			s.onerror = () => reject(new Error('load-fail'));
			document.head.appendChild(s);
		});
	}

	function renderMarkers() {
		if (!map || !W.AMap) return;
		// 清除旧标记
		markers.forEach((m) => { try { m.setMap(null); } catch {} });
		markers = [];

		for (const f of flights) {
			const lat = Number(f.lat);
			const lng = Number(f.lng);
			if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
			const marker = new W.AMap.Marker({
				position: [lng, lat],
				title: `${f.flight_iata || ''} ${f.dep_iata || ''}→${f.arr_iata || ''}`,
				anchor: 'center',
			});
			marker.setMap(map);
			markers.push(marker);
		}
	}

	onMount(async () => {
		if (!containerEl) return;
		try {
			await loadAmapScript();
			amapLoaded = true;
			// 等 DOM 就绪再 new Map
			await new Promise((r) => setTimeout(r, 0));
			map = new W.AMap.Map(containerEl, {
				zoom: 3,
				center: [20, 0],
				viewMode: '2D',
			});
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
	{#if !window.APP_CONFIG?.AMAP_KEY}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
			<span class="rounded bg-background/80 px-3 py-1.5 text-sm text-muted-foreground">未配置高德地图 Key，地图暂不可用</span>
		</div>
	{:else if !amapLoaded}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
			<span class="rounded bg-background/80 px-3 py-1.5 text-sm text-muted-foreground">地图加载中…</span>
		</div>
	{/if}
</div>
