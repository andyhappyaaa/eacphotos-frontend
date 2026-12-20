<script>
	import { onDestroy } from 'svelte';
	import { api } from '$lib/api';
	import { flightsQuery } from '$lib/flights';
	import { lang } from '$lib/stores/i18n';
	import { isLoggedIn } from '$lib/stores/auth';
	import { loadAmapScript } from '$lib/amap';
	import { Button } from '$lib/components/ui/button';
	import { openLoginPopup } from '$lib/popup-login';

	/** @type {{ flight?: Record<string, any> | null }} */
	let { flight = null } = $props();

	let info = $state(null);
	let loading = $state(false);
	let error = $state('');
	/** @type {Array<Record<string, any>>} */
	let photos = $state([]);

	// 常见机场中英文名（IATA → [中文, English]），其余回退到 AirLabs 英文名或代码
	const AIRPORTS = {
		PEK: ['北京首都', 'Beijing Capital'], PKX: ['北京大兴', 'Beijing Daxing'],
		PVG: ['上海浦东', 'Shanghai Pudong'], SHA: ['上海虹桥', 'Shanghai Hongqiao'],
		CAN: ['广州白云', 'Guangzhou Baiyun'], SZX: ['深圳宝安', 'Shenzhen Baoan'],
		CTU: ['成都双流', 'Chengdu Shuangliu'], TFU: ['成都天府', 'Chengdu Tianfu'],
		CKG: ['重庆江北', 'Chongqing Jiangbei'], HGH: ['杭州萧山', 'Hangzhou Xiaoshan'],
		XIY: ['西安咸阳', 'Xi\'an Xianyang'], KMG: ['昆明长水', 'Kunming Changshui'],
		WUH: ['武汉天河', 'Wuhan Tianhe'], CSX: ['长沙黄花', 'Changsha Huanghua'],
		NKG: ['南京禄口', 'Nanjing Lukou'], XMN: ['厦门高崎', 'Xiamen Gaoqi'],
		TAO: ['青岛胶东', 'Qingdao Jiaodong'], DLC: ['大连周水子', 'Dalian Zhoushuizi'],
		HRB: ['哈尔滨太平', 'Harbin Taiping'], URC: ['乌鲁木齐地窝堡', 'Urumqi Diwopu'],
		HAK: ['海口美兰', 'Haikou Meilan'], SYX: ['三亚凤凰', 'Sanya Phoenix'],
		HKG: ['香港国际', 'Hong Kong Intl'], TPE: ['台北桃园', 'Taipei Taoyuan'],
		NRT: ['东京成田', 'Tokyo Narita'], HND: ['东京羽田', 'Tokyo Haneda'],
		KIX: ['大阪关西', 'Osaka Kansai'], ICN: ['首尔仁川', 'Seoul Incheon'],
		SIN: ['新加坡樟宜', 'Singapore Changi'], KUL: ['吉隆坡', 'Kuala Lumpur'],
		BKK: ['曼谷素万那普', 'Bangkok Suvarnabhumi'], DXB: ['迪拜', 'Dubai'],
		DOH: ['多哈', 'Doha'], IST: ['伊斯坦布尔', 'Istanbul'],
		LHR: ['伦敦希思罗', 'London Heathrow'], CDG: ['巴黎戴高乐', 'Paris CDG'],
		FRA: ['法兰克福', 'Frankfurt'], AMS: ['阿姆斯特丹', 'Amsterdam Schiphol'],
		JFK: ['纽约肯尼迪', 'New York JFK'], LAX: ['洛杉矶', 'Los Angeles'],
		SFO: ['旧金山', 'San Francisco'], ORD: ['芝加哥奥黑尔', 'Chicago O\'Hare'],
		ATL: ['亚特兰大', 'Atlanta'], SYD: ['悉尼', 'Sydney'], MEL: ['墨尔本', 'Melbourne'],
		YVR: ['温哥华', 'Vancouver'], YYZ: ['多伦多', 'Toronto Pearson']
	};

	function isZh() { return $lang === 'zh' || $lang === 'zh-TW'; }

	/** @param {string | null | undefined} code @param {{name?: string, city?: string}} air */
	function airportName(code, air) {
		if (!code) return '—';
		const a = AIRPORTS[code];
		if (a) return isZh() ? `${a[0]} (${code})` : `${a[1]} (${code})`;
		const en = air?.name || air?.city || '';
		return en ? `${en} (${code})` : code;
	}

	/** @param {string | null | undefined} code */
	function countryName(code) {
		if (!code) return '—';
		try {
			const l = $lang === 'zh' ? 'zh' : ($lang === 'zh-TW' ? 'zh-Hant' : 'en');
			return new Intl.DisplayNames([l], { type: 'region' }).of(code) || code;
		} catch { return code; }
	}

	/** @param {any} v @param {string} [unit] */
	function fmt(v, unit = '') {
		if (v === null || v === undefined || v === '') return '—';
		return String(v) + (unit ? ' ' + unit : '');
	}
	function speedKmh(v) { const n = Number(v); return Number.isFinite(n) ? `${Math.round(n)} km/h` : '—'; }

	function buildQuery(f) {
		if (!f) return '';
		if (f.flight_iata) return 'flight_iata=' + encodeURIComponent(f.flight_iata);
		if (f.flight_icao) return 'flight_icao=' + encodeURIComponent(f.flight_icao);
		if (f.reg_number) return 'reg_number=' + encodeURIComponent(f.reg_number);
		return '';
	}

	async function load() {
		const q = buildQuery(flight);
		if (!q || !$isLoggedIn) { loading = false; return; }
		loading = true; error = ''; info = null; photos = [];
		try {
			const d = await flightsQuery(`/api/flights/info?${q}`, { noRedirect: true });
			info = d;
			const reg = d?.aircraft?.reg_number || d?.flight?.reg_number || flight?.reg_number;
			if (reg) {
				try {
					const pr = await api(`/api/photos/search?registration=${encodeURIComponent(reg)}&limit=6`, { bypassSession: true, noRedirect: true });
					const pd = await pr.json();
					photos = (pd?.photos || []).filter((p) => (p.registration || '').toUpperCase() === String(reg).toUpperCase());
				} catch { photos = []; }
			}
		} catch (e) { error = e instanceof Error ? e.message : 'failed'; }
		finally { loading = false; }
	}

	// flight 变化时重新加载（地图点飞机 / 列表点行 / 信息页查询）
	$effect(() => { flight; load(); });

	// ── 航线地图（起降机场连线，info 就绪后渲染） ──
	let routeEl = $state(null);
	let routeMap = $state(null);
	$effect(() => {
		info; routeEl;
		if (typeof window === 'undefined' || !routeEl || !info) return;
		const dep = info.dep_airport; const arr = info.arr_airport;
		const pts = [];
		if (dep?.lat && dep?.lng) pts.push([Number(dep.lng), Number(dep.lat)]);
		if (arr?.lat && arr?.lng) pts.push([Number(arr.lng), Number(arr.lat)]);
		if (pts.length < 2) return;
		if (routeMap) { try { routeMap.destroy?.(); } catch {} routeMap = null; }
		(async () => {
			try {
				await loadAmapScript();
				await new Promise((r) => setTimeout(r, 0));
				if (!routeEl) return;
				const m = new window.AMap.Map(routeEl, { zoom: 3, center: [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], viewMode: '2D' });
				m.add(new window.AMap.Polyline({ path: pts, strokeColor: '#3b82f6', strokeWeight: 3, strokeOpacity: 0.8 }));
				pts.forEach((p, i) => m.add(new window.AMap.Marker({ position: p, content: `<div style="width:8px;height:8px;border-radius:50%;background:${i === 0 ? '#22c55e' : '#ef4444'}"></div>`, offset: new window.AMap.Pixel(-4, -4) })));
				routeMap = m;
			} catch { routeMap = null; }
		})();
	});
	onDestroy(() => { try { routeMap?.destroy?.(); } catch {} routeMap = null; });
</script>

{#if !$isLoggedIn}
	<div class="flex flex-col items-center gap-3 py-8 text-center">
		<p class="text-sm text-muted-foreground">登录后查看航班详情、同机照片与航线地图</p>
		<Button onclick={() => openLoginPopup('/flights')} class="w-full">通过 OAuth 登录 eac 账号</Button>
	</div>
{:else if loading}
	<div class="py-6 text-center text-sm text-muted-foreground">加载航班详情…</div>
{:else if error}
	<div class="py-6 text-center text-sm text-destructive">加载失败：{error}</div>
{:else if info || flight}
	{@const f = info?.flight || flight || {}}
	{@const ac = info?.aircraft}
	<div class="space-y-3 text-sm">
		<!-- 航线 -->
		<div class="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
			<div class="flex-1">
				<div class="font-semibold">{fmt(f.dep_iata || f.dep_icao)}</div>
				<div class="text-xs text-muted-foreground">{airportName(f.dep_iata || f.dep_icao, info?.dep_airport)}</div>
			</div>
			<div class="text-muted-foreground">→</div>
			<div class="flex-1 text-right">
				<div class="font-semibold">{fmt(f.arr_iata || f.arr_icao)}</div>
				<div class="text-xs text-muted-foreground">{airportName(f.arr_iata || f.arr_icao, info?.arr_airport)}</div>
			</div>
		</div>

		<!-- 时刻 -->
		<div class="grid grid-cols-2 gap-2">
			<div class="rounded-lg border p-2">
				<div class="text-xs text-muted-foreground">{isZh() ? '计划出发' : 'Scheduled dep'}</div>
				<div class="font-medium">{fmt(f.dep_time || f.dep_time_utc)}</div>
				<div class="text-xs text-muted-foreground">UTC {fmt(f.dep_time_utc)}</div>
			</div>
			<div class="rounded-lg border p-2">
				<div class="text-xs text-muted-foreground">{isZh() ? '实际出发' : 'Actual dep'}</div>
				<div class="font-medium">{fmt(f.dep_actual)}</div>
				<div class="text-xs text-muted-foreground">{f.dep_estimated ? (isZh() ? '预计 ' : 'Est ') + f.dep_estimated : ''}</div>
			</div>
			<div class="rounded-lg border p-2">
				<div class="text-xs text-muted-foreground">{isZh() ? '计划到达' : 'Scheduled arr'}</div>
				<div class="font-medium">{fmt(f.arr_time || f.arr_time_utc)}</div>
				<div class="text-xs text-muted-foreground">UTC {fmt(f.arr_time_utc)}</div>
			</div>
			<div class="rounded-lg border p-2">
				<div class="text-xs text-muted-foreground">{isZh() ? '实际到达' : 'Actual arr'}</div>
				<div class="font-medium">{fmt(f.arr_actual)}</div>
				<div class="text-xs text-muted-foreground">{f.arr_estimated ? (isZh() ? '预计 ' : 'Est ') + f.arr_estimated : ''}</div>
			</div>
		</div>

		<!-- 飞机与实时 -->
		<div class="grid grid-cols-2 gap-x-3 gap-y-1">
			<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{isZh() ? '机型' : 'Aircraft'}</span><span class="font-medium">{fmt(ac?.model || f.aircraft_icao)}</span></div>
			<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{isZh() ? '注册号' : 'Registration'}</span><span class="font-medium">{fmt(ac?.reg_number || f.reg_number)}</span></div>
			<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{isZh() ? '注册地' : 'Country'}</span><span class="font-medium">{countryName(ac?.flag)}</span></div>
			<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{isZh() ? '序列号 (MSN)' : 'MSN'}</span><span class="font-medium">{fmt(ac?.msn)}</span></div>
			<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{isZh() ? '机龄' : 'Age'}</span><span class="font-medium">{fmt(ac?.age, isZh() ? '年' : 'yr')}</span></div>
			<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{isZh() ? '状态' : 'Status'}</span><span class="font-medium">{fmt(f.status)}</span></div>
			<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{isZh() ? '速度' : 'Speed'}</span><span class="font-medium">{speedKmh(f.speed)}</span></div>
			<div class="flex justify-between border-b pb-1"><span class="text-muted-foreground">{isZh() ? '高度' : 'Altitude'}</span><span class="font-medium">{fmt(f.alt, 'm')}</span></div>
		</div>

		<!-- 图库同注册号照片 -->
		{#if photos.length > 0}
			<div>
				<div class="mb-1 text-xs font-medium text-muted-foreground">{isZh() ? '图库中的同机照片' : 'Photos of this aircraft'}</div>
				<div class="flex gap-2 overflow-x-auto">
					{#each photos as p}
						<a href={'/photo/' + p.id} class="shrink-0">
							<img src={p.thumbnail} alt={p.title || p.registration} class="h-20 w-28 rounded-lg border object-cover" loading="lazy" />
						</a>
					{/each}
				</div>
			</div>
		{/if}

		<!-- 航线地图 -->
		<div bind:this={routeEl} class="h-40 w-full overflow-hidden rounded-lg border"></div>
	</div>
{/if}
