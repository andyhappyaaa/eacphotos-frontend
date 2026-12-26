<script>
	import { onMount, onDestroy } from 'svelte';
	import { loadAmapScript } from '$lib/amap';
	import { loadLocaScript } from '$lib/loca';
	import FlightDetail from './FlightDetail.svelte';
	import { Dialog, DialogContent, DialogHeader, DialogTitle } from '$lib/components/ui/dialog';

	/** @type {{ flights?: Array<Record<string, any>> }} */
	let { flights = [] } = $props();

	/** @type {HTMLDivElement | null} */
	let containerEl = $state(null);
	let ready = $state(false);
	let error = $state('');
	let selected = $state(null);
	let showDetail = $state(false);

	/** @type {any} */
	let map = null;
	/** @type {any} */
	let loca = null;
	/** @type {any[]} */
	let layers = [];

	// 俯视飞机（机头朝上 = 正北），Loca ScatterLayer 的 rotation 以正北为起点顺时针旋转
	const PLANE_PATH =
		'M32 2 C34 2 35.5 6 35.5 12 L36.5 24 L61 39 L61 43 L36 35 L35.5 50 L46 56 L46 59 L32 55 L18 59 L18 56 L28.5 50 L28 35 L3 43 L3 39 L27.5 24 L28.5 12 C28.5 6 30 2 32 2 Z';

	// 颜色分带：地面/落地 → 灰；低空 → 琥珀；高空 → 蓝→紫→粉
	const BANDS = [
		{ color: '#94a3b8', label: '地面/落地', match: (f) => ['landed', 'scheduled', 'cancelled', 'unknown'].includes(String(f.status || '').toLowerCase()) },
		{ color: '#f59e0b', label: '<1000m', match: (f) => Number(f.alt || 0) < 1000 },
		{ color: '#38bdf8', label: '1000–6000m', match: (f) => Number(f.alt || 0) < 6000 },
		{ color: '#818cf8', label: '6000–11000m', match: (f) => Number(f.alt || 0) < 11000 },
		{ color: '#f472b6', label: '≥11000m', match: () => true }
	];

	// 生成带颜色的飞机纹理（白色填充改为颜色 + 深色描边）
	function planeTexture(color) {
		const c = document.createElement('canvas');
		c.width = 64;
		c.height = 64;
		const ctx = c.getContext('2d');
		if (!ctx) return null;
		const p = new Path2D(PLANE_PATH);
		ctx.fillStyle = color;
		ctx.strokeStyle = '#0b1220';
		ctx.lineWidth = 3;
		ctx.lineJoin = 'round';
		ctx.fill(p);
		ctx.stroke(p);
		return c;
	}

	function toFeature(f) {
		const lat = Number(f.lat);
		const lng = Number(f.lng);
		if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
		return {
			type: 'Feature',
			properties: {
				dir: Number(f.dir) || 0,
				alt: Number(f.alt) || 0,
				status: String(f.status || ''),
				flight_iata: String(f.flight_iata || ''),
				flight_icao: String(f.flight_icao || ''),
				dep_iata: String(f.dep_iata || ''),
				arr_iata: String(f.arr_iata || ''),
				reg_number: String(f.reg_number || ''),
				aircraft_icao: String(f.aircraft_icao || '')
			},
			geometry: { type: 'Point', coordinates: [lng, lat] }
		};
	}

	function rebuild() {
		if (!loca || !map || !window.Loca) return;

		// 清理旧图层
		layers.forEach((l) => { try { loca.remove(l); } catch {} try { l.destroy?.(); } catch {} });
		layers = [];

		// 按颜色分带拆分数据（每个带一个图层 + 一个预着色纹理）
		const byBand = BANDS.map(() => []);
		for (const f of flights) {
			const feat = toFeature(f);
			if (!feat) continue;
			const idx = BANDS.findIndex((b) => b.match(f));
			if (idx >= 0) byBand[idx].push(feat);
		}

		BANDS.forEach((band, i) => {
			if (!byBand[i].length) return;
			const texture = planeTexture(band.color);
			if (!texture) return;
			const layer = new window.Loca.ScatterLayer({ zIndex: 110, opacity: 0.95, zooms: [1, 22] });
			layer.setSource(new window.Loca.GeoJSONSource({ data: { type: 'FeatureCollection', features: byBand[i] } }));
			layer.setStyle({
				unit: 'px',
				size: [18, 18],
				texture,
				rotation: (index, feature) => Number(feature && feature.properties && feature.properties.dir) || 0
			});
			layer.on('click', (a, b) => {
				let feature = null;
				if (a && a.properties) feature = a;
				else if (a && a.feature && a.feature.properties) feature = a.feature;
				else if (b && b.properties) feature = b;
				else if (b && b.feature && b.feature.properties) feature = b.feature;
				if (feature) { selected = feature.properties; showDetail = true; }
			});
			loca.add(layer);
			layers.push(layer);
		});

		try { loca.animate(); } catch {}
	}

	onMount(async () => {
		if (!containerEl) return;
		if (!window.APP_CONFIG?.AMAP_KEY) { error = '未配置高德地图 Key，地图暂不可用'; return; }
		try {
			await loadAmapScript();
			await loadLocaScript();
			await new Promise((r) => setTimeout(r, 0));
			map = new window.AMap.Map(containerEl, { zoom: 3, center: [20, 0], viewMode: '2D' });
			loca = new window.Loca.Container({ map });
			ready = true;
			rebuild();
		} catch (e) {
			error = e instanceof Error ? (e.message === 'no-key' ? '未配置高德地图 Key' : e.message) : '地图加载失败';
		}
	});

	// flights 更新时重建（数据量不大，重建足够快；避免 DOM 节点爆炸）
	$effect(() => {
		flights;
		if (ready && loca) rebuild();
	});

	onDestroy(() => {
		try { loca?.destroy?.(); } catch {}
		try { map?.destroy?.(); } catch {}
		loca = null;
		map = null;
	});
</script>

<div class="relative">
	<div bind:this={containerEl} class="h-[420px] w-full overflow-hidden rounded-xl border"></div>
	{#if error}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
			<span class="rounded bg-background/80 px-3 py-1.5 text-sm text-muted-foreground">{error}</span>
		</div>
	{:else if !ready}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
			<span class="rounded bg-background/80 px-3 py-1.5 text-sm text-muted-foreground">地图加载中…</span>
		</div>
	{/if}
</div>

<!-- 颜色图例（按高度/地面状态） -->
<div class="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
	{#each BANDS as band}
		<span class="inline-flex items-center gap-1">
			<span class="h-2.5 w-2.5 rounded-full" style:background={band.color}></span>{band.label}
		</span>
	{/each}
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
