<script>
	import { onMount, onDestroy } from 'svelte';

	// 底部右下角常驻气泡
	let showBubble = $state(true);
	// 右边边界「反馈」气泡（监听到截屏/粘贴图片后弹出）
	let showEdge = $state(false);
	let edgeHasImage = $state(false);

	const SHOT_KEY = 'eac_feedback_shot';

	/** @param {File} file */
	function fileToDataUrl(file) {
		return new Promise((resolve) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result || ''));
			reader.onerror = () => resolve('');
			reader.readAsDataURL(file);
		});
	}

	/** @param {string} dataUrl */
	function stashShot(dataUrl) {
		if (!dataUrl) return;
		try { sessionStorage.setItem(SHOT_KEY, dataUrl); } catch {}
	}

	/** @param {ClipboardEvent} e */
	async function onPaste(e) {
		const items = e.clipboardData?.items;
		if (!items) return;
		for (const item of items) {
			if (item.kind === 'file' && item.type.startsWith('image/')) {
				const file = item.getAsFile();
				if (file) {
					const dataUrl = await fileToDataUrl(file);
					if (dataUrl) { stashShot(dataUrl); edgeHasImage = true; showEdge = true; }
				}
				return;
			}
		}
	}

	/** @param {KeyboardEvent} e */
	function onKey(e) {
		if (e.key === 'PrintScreen') { showEdge = true; }
	}

	/** 点右边「反馈」气泡：带着截图进反馈页 */
	function goFeedbackEdge() {
		window.location.href = '/feedback';
	}

	onMount(() => {
		window.addEventListener('paste', onPaste);
		window.addEventListener('keydown', onKey);
	});
	onDestroy(() => {
		// Svelte 5 SSR 会在 close_render 阶段执行 onDestroy 回调，需防 window 未定义
		if (typeof window === 'undefined') return;
		window.removeEventListener('paste', onPaste);
		window.removeEventListener('keydown', onKey);
	});
</script>

<!-- 底部右下角常驻反馈气泡 -->
{#if showBubble}
	<a
		href="/feedback"
		class="fixed bottom-6 right-6 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:scale-105"
		title="反馈"
		aria-label="反馈"
	>💬</a>
{/if}

<!-- 右边边界「反馈」气泡（监听到截屏后弹出） -->
{#if showEdge}
	<div class="fixed right-0 top-1/2 z-50 -translate-y-1/2">
		<button
			type="button"
			class="flex items-center gap-2 rounded-l-xl border border-r-0 bg-background px-3 py-2 text-sm font-medium shadow-lg transition hover:bg-secondary"
			onclick={goFeedbackEdge}
		>
			<span>{edgeHasImage ? '📸' : '💬'}</span>
			<span>反馈</span>
		</button>
		<button type="button" class="absolute -top-2 -right-0 block h-4 w-4 text-xs text-muted-foreground" onclick={() => (showEdge = false)} aria-label="关闭">×</button>
	</div>
{/if}
