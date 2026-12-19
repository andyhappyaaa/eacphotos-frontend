// 高德地图 JS API 2.0 加载器（含安全密钥），供 FlightMap / FlightDetail 共用。
// 仅在浏览器端调用；SSR 不执行。
export function loadAmapScript() {
	return new Promise((resolve, reject) => {
		if (window.AMap) { resolve(window.AMap); return; }
		const key = String(window.APP_CONFIG?.AMAP_KEY || '').trim();
		if (!key) { reject(new Error('no-key')); return; }
		const jscode = String(window.APP_CONFIG?.AMAP_SECURITY_CODE || '').trim();
		if (jscode) {
			window._AMapSecurityConfig = { securityJsCode: jscode };
		}
		const ex = document.querySelector('script[src*="webapi.amap.com/maps"]');
		if (ex) {
			if (window.AMap) { resolve(window.AMap); return; }
			ex.addEventListener('load', () => window.AMap ? resolve(window.AMap) : reject(new Error('load-fail')));
			return;
		}
		const s = document.createElement('script');
		s.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}`;
		s.async = true;
		s.onload = () => window.AMap ? resolve(window.AMap) : reject(new Error('load-fail'));
		s.onerror = () => reject(new Error('load-fail'));
		document.head.appendChild(s);
	});
}
