<script>
	import { onMount, onDestroy } from 'svelte';
	import { loadAmapScript } from '$lib/amap';

	/** @type {{ info?: any }} */
	let { info = null } = $props();

	/** @type {HTMLDivElement | null} */
	let containerEl = $state(null);
	let error = $state('');
	/** @type {any} */
	let map = null;

	const PLANE_PATH =
		'M32 2 C34 2 35.5 6 35.5 12 L36.5 24 L61 39 L61 43 L36 35 L35.5 50 L46 56 L46 59 L32 55 L18 59 L18 56 L28.5 50 L28 35 L3 43 L3 39 L27.5 24 L28.5 12 C28.5 6 30 2 32 2 Z';

	function dot(color) {
		return `<div style="width:12px;height:12px;border-radius:50%;border:2px solid #fff;background:${color};box-shadow:0 0 4px rgba(0,0,0,.5)"></div>`;
	}
	function planeIcon(dir) {
		return `<div style="width:22px;height:22px;transform:rotate(${dir}deg);"><svg viewBox="0 0 64 64" width="22" height="22"><path fill="#2563eb" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" d="${PLANE_PATH}"/></svg></div>`;
	}

	function render() {
		if (!map || !window.AMap || !info) return;
		try { map.clearMap(); } catch {}
		const dep = info.dep_airport;
		const arr = info.arr_airport;
		const f = info.flight || {};

		const depP = dep?.lat && dep?.lng ? [Number(dep.lng), Number(dep.lat)] : null;
		const arrP = arr?.lat && arr?.lng ? [Number(arr.lng), Number(arr.lat)] : null;
		const curP = f?.lat && f?.lng ? [Number(f.lng), Number(f.lat)] : null;

		// 轨迹线：出发 → 当前位置 → 到达（虚线）
		const track = [depP, curP, arrP].filter(Boolean);
		if (track.length >= 2) {
			map.add(new window.AMap.Polyline({
				path: track,
				strokeColor: '#3b82f6',
				strokeWeight: 4,
				strokeOpacity: 0.9,
				strokeStyle: 'dashed'
			}));
		}

		// 起降机场标记
		if (depP) map.add(new window.AMap.Marker({ position: depP, content: dot('#22c55e'), offset: new window.AMap.Pixel(-6, -6) }));
		if (arrP) map.add(new window.AMap.Marker({ position: arrP, content: dot('#ef4444'), offset: new window.AMap.Pixel(-6, -6) }));

		// 飞机当前位置（按航向旋转）
		if (curP) {
			map.add(new window.AMap.Marker({ position: curP, content: planeIcon(Number(f.dir) || 0), offset: new window.AMap.Pixel(-11, -11) }));
		}

		// 自适应视野
		const all = [depP, curP, arrP].filter(Boolean);
		if (all.length >= 2) {
			const lngs = all.map((p) => p[0]);
			const lats = all.map((p) => p[1]);
			const mid = [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
			map.setZoomAndCenter(4, mid);
		} else if (all.length === 1) {
			map.setZoomAndCenter(6, all[0]);
		}
	}

	onMount(async () => {
		if (!containerEl) return;
		if (!window.APP_CONFIG?.AMAP_KEY) { error = '未配置高德地图 Key，地图暂不可用'; return; }
		try {
			await loadAmapScript();
			await new Promise((r) => setTimeout(r, 0));
			map = new window.AMap.Map(containerEl, { zoom: 3, center: [20, 0], viewMode: '2D' });
			render();
		} catch (e) {
			error = e instanceof Error ? e.message : '地图加载失败';
		}
	});

	$effect(() => {
		info;
		if (map) render();
	});

	onDestroy(() => { try { map?.destroy?.(); } catch {} map = null; });
</script>

<div class="relative">
	<div bind:this={containerEl} class="h-[480px] w-full overflow-hidden rounded-xl border"></div>
	{#if error}
		<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
			<span class="rounded bg-background/80 px-3 py-1.5 text-sm text-muted-foreground">{error}</span>
		</div>
	{/if}
</div>
