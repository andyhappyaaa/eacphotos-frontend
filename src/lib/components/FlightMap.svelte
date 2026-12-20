<script>
	import { onMount, onDestroy } from 'svelte';
	import { loadMapLibre } from '$lib/map/maplibre';
	import { makePlaneSDF } from '$lib/map/sdf';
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

	let map = null;
	let maplibregl = null;
	let disposed = false;
	/** @type {Map<string, any> | null} */
	let prevById = null;
	let updateTimer = 0;
	let lastUpdate = 0;

	// ── 数据模型（GeoJSON + 稳定 id，供 updateData 增量） ──
	function featureId(f) {
		return f.hex || f.reg_number || f.flight_icao || f.flight_iata || (f.lat + ':' + f.lng);
	}
	function toProps(f) {
		return {
			dir: Number(f.dir) || 0,
			alt: Number(f.alt) || 0,
			speed: Number(f.speed) || 0,
			status: String(f.status || ''),
			flight_iata: String(f.flight_iata || ''),
			flight_icao: String(f.flight_icao || ''),
			dep_iata: String(f.dep_iata || ''),
			arr_iata: String(f.arr_iata || ''),
			reg_number: String(f.reg_number || ''),
			airline_iata: String(f.airline_iata || ''),
			aircraft_icao: String(f.aircraft_icao || '')
		};
	}
	function toFeature(f) {
		const lat = Number(f.lat);
		const lng = Number(f.lng);
		if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
		return {
			type: 'Feature',
			id: featureId(f),
			properties: toProps(f),
			geometry: { type: 'Point', coordinates: [lng, lat] }
		};
	}
	function signature(feat) {
		const c = feat.geometry.coordinates;
		const p = feat.properties;
		return c[0] + ':' + c[1] + '|' + p.dir + '|' + p.alt + '|' + p.speed + '|' + p.status;
	}
	function propsToDiff(props) {
		return Object.keys(props).map((k) => ({ key: k, value: props[k] }));
	}

	function graticule() {
		const lines = [];
		for (let lng = -180; lng <= 180; lng += 20) lines.push([[lng, -85], [lng, 85]]);
		for (let lat = -80; lat <= 80; lat += 20) lines.push([[-180, lat], [180, lat]]);
		return { type: 'Feature', geometry: { type: 'MultiLineString', coordinates: lines } };
	}

	// 飞机颜色：地面/已落地 → 灰/琥珀；空中按高度渐变（SDF icon-color）
	const ALT_COLOR = [
		'case',
		['in', ['get', 'status'], ['literal', ['landed', 'scheduled', 'cancelled', 'unknown']]], '#94a3b8',
		['<', ['coalesce', ['get', 'alt'], 0], 1000], '#f59e0b',
		['interpolate', ['linear'], ['coalesce', ['get', 'alt'], 0],
			1000, '#38bdf8',
			6000, '#818cf8',
			11000, '#f472b6'
		]
	];

	function buildStyle() {
		return {
			version: 8,
			sources: {
				graticule: { type: 'geojson', data: graticule() },
				planes: {
					type: 'geojson',
					data: { type: 'FeatureCollection', features: [] },
					cluster: true,
					clusterRadius: 45,
					clusterMaxZoom: 9
				}
			},
			layers: [
				{ id: 'background', type: 'background', paint: { 'background-color': '#0b1220' } },
				{ id: 'graticule', type: 'line', source: 'graticule', paint: { 'line-color': '#1e293b', 'line-width': 0.6 } },
				// 聚合圈（circle 图层，按点数量分级）
				{
					id: 'cluster-circle',
					type: 'circle',
					source: 'planes',
					filter: ['has', 'point_count'],
					paint: {
						'circle-color': ['step', ['get', 'point_count'], '#2563eb', 10, '#6366f1', 50, '#a855f7', 200, '#ec4899'],
						'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 50, 24, 200, 30],
						'circle-stroke-color': '#0b1220',
						'circle-stroke-width': 2,
						'circle-opacity': 0.9
					}
				},
				// 飞机（未聚合，SDF symbol 图层）
				{
					id: 'plane-symbol',
					type: 'symbol',
					source: 'planes',
					filter: ['!', ['has', 'point_count']],
					layout: {
						'icon-image': 'plane',
						'icon-rotate': ['coalesce', ['get', 'dir'], 0],
						'icon-rotation-alignment': 'map',
						'icon-allow-overlap': false,
						'icon-ignore-placement': false,
						// 随 zoom 调整大小，避免满屏糊成一团
						'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 4, 0.55, 7, 0.75, 10, 0.95, 14, 1.15]
					},
					paint: {
						'icon-color': ALT_COLOR,
						'icon-halo-color': '#0b1220',
						'icon-halo-width': 2,
						'icon-opacity': 0.95
					}
				}
			]
		};
	}

	function applyDynamicDpr() {
		if (!map) return;
		const base = window.devicePixelRatio || 1;
		let target = Math.min(base, 2);
		if (flights.length > 300) target = 1;
		else if (flights.length > 150) target = 1.5;
		try { if (typeof map.setPixelRatio === 'function') map.setPixelRatio(target); } catch {}
	}

	// flights 变化 → 节流（≥2s）+ updateData 增量更新
	function applyData(list) {
		const src = map && map.getSource('planes');
		if (!src) return;
		const newById = new Map();
		for (const f of list) {
			const feat = toFeature(f);
			if (feat) newById.set(feat.id, feat);
		}
		const fc = () => ({ type: 'FeatureCollection', features: [...newById.values()] });
		try {
			if (!prevById || prevById.size === 0) {
				src.setData(fc()).catch(() => {});
				prevById = newById;
				return;
			}
			const remove = [];
			const add = [];
			const update = [];
			for (const id of prevById.keys()) if (!newById.has(id)) remove.push(id);
			for (const [id, feat] of newById) {
				if (!prevById.has(id)) { add.push(feat); continue; }
				const old = prevById.get(id);
				if (signature(old) !== signature(feat)) {
					update.push({ id, newGeometry: feat.geometry, addOrUpdateProperties: propsToDiff(feat.properties) });
				}
			}
			if (!remove.length && !add.length && !update.length) return;
			src.updateData({ remove, add, update }).catch(() => { src.setData(fc()).catch(() => {}); });
		} catch {
			src.setData(fc()).catch(() => {});
		}
		prevById = newById;
	}

	function scheduleUpdate() {
		if (updateTimer) return;
		const wait = Math.max(0, 2000 - (performance.now() - lastUpdate));
		updateTimer = window.setTimeout(() => {
			updateTimer = 0;
			lastUpdate = performance.now();
			applyData(flights);
			applyDynamicDpr();
		}, wait);
	}

	$effect(() => {
		flights;
		if (map && ready) scheduleUpdate();
	});

	async function init() {
		if (!containerEl) return;
		try {
			maplibregl = await loadMapLibre();
			if (!maplibregl || disposed) return;
			const sdf = makePlaneSDF(80, 16);
			if (!sdf) { error = '飞机图标生成失败'; return; }

			map = new maplibregl.Map({
				container: containerEl,
				style: buildStyle(),
				center: [20, 20],
				zoom: 1.2,
				minZoom: 1,
				maxZoom: 16,
				pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
				attributionControl: false
			});
			map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

			map.on('load', () => {
				if (disposed) return;
				map.addImage('plane', sdf, { sdf: true, pixelRatio: 2 });
				ready = true;
				applyDynamicDpr();
			});
			map.on('click', 'plane-symbol', (e) => {
				const f = e.features && e.features[0];
				if (f && f.properties) { selected = f.properties; showDetail = true; }
			});
			map.on('click', 'cluster-circle', async (e) => {
				const f = e.features && e.features[0];
				if (!f) return;
				try {
					const src = map.getSource('planes');
					const zoom = await src.getClusterExpansionZoom(f.properties.cluster_id);
					map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(zoom, 14) });
				} catch {}
			});
			map.on('mouseenter', 'plane-symbol', () => { map.getCanvas().style.cursor = 'pointer'; });
			map.on('mouseleave', 'plane-symbol', () => { map.getCanvas().style.cursor = ''; });
		} catch (e) {
			error = e instanceof Error ? e.message : '地图加载失败';
		}
	}

	onMount(init);

	onDestroy(() => {
		disposed = true;
		if (updateTimer) clearTimeout(updateTimer);
		try { map?.remove?.(); } catch {}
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
