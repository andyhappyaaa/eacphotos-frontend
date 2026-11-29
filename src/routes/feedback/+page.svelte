<script>
	import { api } from '$lib/api';
	import { showToast } from '$lib/stores/toast';
	import Turnstile from '$lib/components/Turnstile.svelte';

	let type = $state('ticket'); // 'ticket' | 'feedback'
	let subject = $state('');
	let description = $state('');
	let screenshot = $state(''); // base64 data URL
	let isUrgent = $state(false);
	let turnstileToken = $state('');
	let submitting = $state(false);

	/** @param {Event} e */
	function onFile(e) {
		const input = /** @type {HTMLInputElement} */ (e.target);
		const f = input.files?.[0];
		if (!f) return;
		if (!f.type.startsWith('image/')) { showToast('请选择图片文件', 'error'); return; }
		if (f.size > 4 * 1024 * 1024) { showToast('截图需小于 4MB', 'error'); return; }
		const reader = new FileReader();
		reader.onload = () => { screenshot = String(reader.result || ''); };
		reader.onerror = () => { showToast('读取截图失败', 'error'); };
		reader.readAsDataURL(f);
	}

	/** @param {string} tk */
	function onTsSuccess(tk) { turnstileToken = tk; }
	function onTsExpired() { turnstileToken = ''; }

	async function submit() {
		if (submitting) return;
		if (!subject.trim()) { showToast('请填写标题', 'error'); return; }
		if (!description.trim()) { showToast('请填写问题描述（含复现流程）', 'error'); return; }
		if (!turnstileToken) { showToast('请完成人机验证', 'error'); return; }
		submitting = true;
		try {
			const resp = await api('/api/tickets', {
				method: 'POST',
				body: JSON.stringify({
					type,
					subject: subject.trim(),
					description: description.trim(),
					screenshot: screenshot || undefined,
					is_urgent: isUrgent,
					turnstileToken
				})
			});
			const data = await resp.json();
			if (!resp.ok) throw new Error(data?.error || '提交失败');
			showToast('已提交，感谢反馈', 'success');
			subject = ''; description = ''; screenshot = ''; isUrgent = false; turnstileToken = '';
			setTimeout(() => { window.location.reload(); }, 1200);
		} catch (e) {
			showToast(e instanceof Error ? e.message : '提交失败', 'error');
		} finally {
			submitting = false;
		}
	}
</script>

<div class="container mx-auto max-w-2xl px-5 py-12">
	<div class="mb-8 text-center">
		<h1 class="text-3xl font-bold tracking-tight">工单与反馈</h1>
		<p class="mt-2 text-muted-foreground">遇到问题或想提建议？告诉我们</p>
	</div>

	<div class="space-y-5 rounded-xl border p-6">
		<!-- 类型切换 -->
		<div class="flex gap-2">
			<button type="button" class="rounded-lg px-4 py-2 text-sm transition-colors {type === 'ticket' ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted'}" onclick={() => (type = 'ticket')}>问题工单</button>
			<button type="button" class="rounded-lg px-4 py-2 text-sm transition-colors {type === 'feedback' ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted'}" onclick={() => (type = 'feedback')}>建议反馈</button>
		</div>

		<div>
			<label class="mb-1 block text-sm font-medium">标题</label>
			<input type="text" bind:value={subject} maxlength="200" placeholder="一句话概括" class="w-full rounded-lg border bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
		</div>

		<div>
			<label class="mb-1 block text-sm font-medium">{type === 'ticket' ? '问题描述' : '建议内容'}</label>
			<textarea rows="6" bind:value={description} maxlength="5000" placeholder={type === 'ticket' ? '请描述问题，并包含复现流程（步骤越详细越好）' : '说说你的建议'} class="w-full resize-none rounded-lg border bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"></textarea>
		</div>

		<div>
			<label class="mb-1 block text-sm font-medium">问题截图（可选，≤4MB）</label>
			<input type="file" accept="image/*" onchange={onFile} class="block w-full text-sm" />
			{#if screenshot}
				<img src={screenshot} alt="截图预览" class="mt-2 max-h-40 rounded-lg border" />
			{/if}
		</div>

		<label class="flex items-center gap-2 text-sm">
			<input type="checkbox" bind:checked={isUrgent} />
			标记为加急
		</label>

		<div class="min-h-[65px]">
			<Turnstile containerId="feedback-turnstile" onReady={() => {}} onSuccess={onTsSuccess} onExpired={onTsExpired} />
		</div>

		<button type="button" class="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60" onclick={submit} disabled={submitting}>
			{submitting ? '提交中…' : '提交'}
		</button>
	</div>
</div>
