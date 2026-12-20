// 高德 Loca 2.x 可视化库加载器（依赖 AMap JS API 2.0，WebGL 渲染）。
// 仅在浏览器端调用；SSR 不执行。
export function loadLocaScript() {
	return new Promise((resolve, reject) => {
		if (window.Loca) { resolve(window.Loca); return; }
		const key = String(window.APP_CONFIG?.AMAP_KEY || '').trim();
		if (!key) { reject(new Error('no-key')); return; }
		const ex = document.querySelector('script[src*="webapi.amap.com/loca"]');
		if (ex) {
			ex.addEventListener('load', () => window.Loca ? resolve(window.Loca) : reject(new Error('load-fail')));
			return;
		}
		const s = document.createElement('script');
		s.src = `https://webapi.amap.com/loca?v=2.0.0&key=${encodeURIComponent(key)}`;
		s.async = true;
		s.onload = () => window.Loca ? resolve(window.Loca) : reject(new Error('load-fail'));
		s.onerror = () => reject(new Error('load-fail'));
		document.head.appendChild(s);
	});
}
