// 在独立浏览器小窗口完成登录；成功后主窗口自动刷新登录态（不用整页跳转）。
import { browser } from '$app/environment';
import { restoreSession } from '$lib/stores/auth';

let bound = false;

function bindDetect() {
	if (bound || !browser) return;
	bound = true;
	// 弹窗把 token 写入 localStorage（同源共享）→ 主窗口收到 storage 事件
	window.addEventListener('storage', (e) => {
		if (e.key === 'eac_oauth_access_token' && e.newValue) restoreSession();
	});
	// 弹窗回调主动 postMessage
	window.addEventListener('message', (e) => {
		if (e.origin !== window.location.origin) return;
		if (e.data && e.data.type === 'eac-login-success') restoreSession();
	});
}

/**
 * 弹窗登录；弹窗被拦截时回退到当前页跳转。
 * @param {string} redirect 登录后（仅回退场景）要回到的路径
 */
export function openLoginPopup(redirect = '/') {
	if (!browser) return;
	bindDetect();
	const params = 'redirect=' + encodeURIComponent(redirect) + '&popup=1';
	const win = window.open('/login?' + params, 'eac_login', 'width=480,height=640,popup=yes');
	if (!win) {
		window.location.href = '/login?redirect=' + encodeURIComponent(redirect);
		return;
	}
	// 兜底：弹窗关闭后刷新一次登录态（无论登录是否完成）
	const poll = setInterval(() => {
		if (win.closed) {
			clearInterval(poll);
			restoreSession();
		}
	}, 500);
}
