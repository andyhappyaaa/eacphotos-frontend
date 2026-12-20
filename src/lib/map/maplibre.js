// MapLibre GL JS 加载器：仅在浏览器端动态 import，并配置 Vite 打包的 Worker URL。
// v6 只有具名导出（Map / NavigationControl / setWorkerUrl …），没有 default 导出。
import { browser } from '$app/environment';
import 'maplibre-gl/dist/maplibre-gl.css';

let _maplibregl = null;

export async function loadMapLibre() {
	if (!browser) return null;
	if (_maplibregl) return _maplibregl;

	const [mod, workerMod] = await Promise.all([
		import('maplibre-gl'),
		import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url')
	]);

	// 生产环境用 Vite 打包出的 Worker URL，避免默认从 CDN 加载 worker（离线/CSP 下会挂）
	const workerUrl = workerMod && workerMod.default;
	if (workerUrl && mod.setWorkerUrl) {
		mod.setWorkerUrl(workerUrl);
	}

	_maplibregl = mod;
	return _maplibregl;
}
