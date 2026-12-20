// 生成「俯视飞机」图标的 Signed Distance Field（SDF）。
// alpha 通道编码有符号距离：128 = 边缘，>128 内部，<128 外部。
// 供 MapLibre `addImage(id, img, { sdf: true })` 配合 `icon-color` / `icon-halo-color` 着色。

// 白色俯视飞机（机头朝上 = 正北），viewBox 0 0 64 64
const PLANE_PATH =
	'M32 2 C34 2 35.5 6 35.5 12 L36.5 24 L61 39 L61 43 L36 35 L35.5 50 L46 56 L46 59 L32 55 L18 59 L18 56 L28.5 50 L28 35 L3 43 L3 39 L27.5 24 L28.5 12 C28.5 6 30 2 32 2 Z';

/**
 * @param {number} size 输出画布边长（px）
 * @param {number} pad  图标四周留白（给 SDF 梯度留空间）
 * @returns {ImageData | null}
 */
export function makePlaneSDF(size = 80, pad = 16) {
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) return null;

	ctx.clearRect(0, 0, size, size);
	const scale = (size - pad * 2) / 64;
	ctx.save();
	ctx.translate(pad, pad);
	ctx.scale(scale, scale);
	ctx.fillStyle = '#ffffff';
	ctx.fill(new Path2D(PLANE_PATH));
	ctx.restore();

	const img = ctx.getImageData(0, 0, size, size);
	const mask = new Uint8Array(size * size);
	for (let i = 0; i < size * size; i++) mask[i] = img.data[i * 4 + 3] > 128 ? 1 : 0;

	// 收集边缘像素（内部且 4 邻域不全为内部）
	const boundary = [];
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const idx = y * size + x;
			if (!mask[idx]) continue;
			const n =
				(x > 0 && mask[idx - 1]) +
				(x < size - 1 && mask[idx + 1]) +
				(y > 0 && mask[idx - size]) +
				(y < size - 1 && mask[idx + size]);
			if (n < 4) boundary.push(x, y);
		}
	}
	if (!boundary.length) return null;

	const out = ctx.createImageData(size, size);
	const distScale = 16; // alpha 随距离变化速度：约 ±8px 内从 128 渐变到 0/255（边缘锐利）
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			let best = Infinity;
			for (let i = 0; i < boundary.length; i += 2) {
				const dx = x - boundary[i];
				const dy = y - boundary[i + 1];
				const d2 = dx * dx + dy * dy;
				if (d2 < best) best = d2;
			}
			const d = Math.sqrt(best);
			const idx = y * size + x;
			const signed = mask[idx] ? d : -d;
			let a = Math.round(128 + signed * distScale);
			a = a < 0 ? 0 : a > 255 ? 255 : a;
			const o = idx * 4;
			out.data[o] = 255;
			out.data[o + 1] = 255;
			out.data[o + 2] = 255;
			out.data[o + 3] = a;
		}
	}
	return out;
}
