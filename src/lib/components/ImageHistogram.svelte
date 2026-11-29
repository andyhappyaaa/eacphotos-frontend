<script>
	let { src = '' } = $props();

	/** @type {HTMLCanvasElement | null} */
	let histCanvas = $state(null);
	/** @type {HTMLCanvasElement | null} */
	let previewCanvas = $state(null);
	let rgb = $state('RGB: —');

	/** @param {string} imageSrc */
	function compute(imageSrc) {
		if (!imageSrc || !histCanvas || !previewCanvas) return;
		const hc = histCanvas;
		const pc = previewCanvas;
		rgb = 'RGB: —';
		const image = new Image();
		image.onload = () => {
			const maxW = 256;
			const scale = Math.min(1, maxW / (image.naturalWidth || 1));
			const w = Math.max(1, Math.round(image.naturalWidth * scale));
			const h = Math.max(1, Math.round(image.naturalHeight * scale));
			const c = document.createElement('canvas');
			c.width = w;
			c.height = h;
			const ctx = c.getContext('2d');
			if (!ctx) return;
			ctx.drawImage(image, 0, 0, w, h);
			let data;
			try { data = ctx.getImageData(0, 0, w, h).data; } catch (e) { rgb = '直方图不可用'; return; }

			const histR = new Array(256).fill(0);
			const histG = new Array(256).fill(0);
			const histB = new Array(256).fill(0);
			for (let i = 0; i < data.length; i += 4) {
				histR[data[i]]++;
				histG[data[i + 1]]++;
				histB[data[i + 2]]++;
			}

			hc.width = 256;
			hc.height = 80;
			const hctx = /** @type {CanvasRenderingContext2D} */ (hc.getContext('2d'));
			let max = 1;
			for (let b = 0; b < 256; b++) max = Math.max(max, histR[b], histG[b], histB[b]);
			/** @param {number[]} hist @param {string} color */
			function draw(hist, color) {
				hctx.fillStyle = color;
				for (let b = 0; b < 256; b++) {
					const v = Math.round((hist[b] / max) * 76);
					hctx.fillRect(b, 78 - v, 1, v);
				}
			}
			draw(histR, 'rgba(239,68,68,0.6)');
			draw(histG, 'rgba(34,197,94,0.6)');
			draw(histB, 'rgba(59,130,246,0.6)');

			pc.width = w;
			pc.height = h;
			const pctx = pc.getContext('2d');
			if (!pctx) return;
			pctx.drawImage(image, 0, 0, w, h);
			pc.onmousemove = (/** @type {MouseEvent} */ e) => {
				const rect = pc.getBoundingClientRect();
				const x = Math.min(w - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * w)));
				const y = Math.min(h - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * h)));
				const idx = (y * w + x) * 4;
				rgb = 'RGB(' + data[idx] + ', ' + data[idx + 1] + ', ' + data[idx + 2] + ')';
			};
			pc.onmouseleave = () => { rgb = 'RGB: —'; };
		};
		image.onerror = () => { rgb = '直方图加载失败'; };
		image.src = imageSrc;
	}

	$effect(() => {
		compute(src);
	});
</script>

<div class="space-y-2">
	<canvas bind:this={histCanvas} width="256" height="80" class="rounded border bg-secondary"></canvas>
	<div class="flex items-center gap-3">
		<canvas bind:this={previewCanvas} class="max-h-32 max-w-[200px] cursor-crosshair rounded border bg-secondary"></canvas>
		<span class="font-mono text-xs text-muted-foreground">{rgb}</span>
	</div>
</div>
