/**
 * 3D 별 렌더링.
 *
 * 발광은 전부 가산 합성('lighter')이다. 가산은 그리는 순서가 결과를 바꾸지 않아서
 * 깊이 정렬이 필요 없다 — 3D인데 z-정렬을 안 해도 되는 이유가 이것이다.
 *
 * 스프라이트는 색온도 24단계로 미리 구워둔다. createRadialGradient를 프레임마다
 * 부르면 별 5만 개에 초당 300만 개의 객체가 생긴다.
 */

const TINTS = 24;
const TEX = 64;

export function createRenderer() {
  const sprites = new Array(TINTS).fill(null);
  let bg = null;
  let bgW = 0;
  let bgH = 0;
  let dpr = 1;

  function ensure(ctx, w, h) {
    const next = ctx.getTransform().a || 1;
    if (bg && bgW === w && bgH === h && dpr === next) return;
    dpr = next;
    bgW = w;
    bgH = h;
    bg = document.createElement('canvas');
    bg.width = Math.max(1, Math.round(w * dpr));
    bg.height = Math.max(1, Math.round(h * dpr));
    const g = bg.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBackground(g, w, h);
  }

  function spriteFor(t) {
    const i = Math.min(TINTS - 1, Math.max(0, (t * TINTS) | 0));
    if (!sprites[i]) sprites[i] = bakeGlow((i + 0.5) / TINTS);
    return sprites[i];
  }

  return {
    /** stats가 있으면 측정값을 채운다. 1단계의 목적이 이 숫자다 */
    render(ctx, w, h, stars, cam, values, stats) {
      ensure(ctx, w, h);

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(bg, 0, 0, w, h);

      const t0 = performance.now();
      ctx.globalCompositeOperation = 'lighter';

      const sizeK = values.starSize;
      const exposure = values.exposure;
      const fade = values.depthFade;
      const maxSize = h * 1.2; // 별 하나가 화면을 뒤덮으면 채우기 비용이 폭발한다
      const fadeRef = cam.distance + values.diskRadius;

      let drawn = 0;
      let pixels = 0;

      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        if (!cam.project(s.x, s.y, s.z)) continue;

        let size = s.size * sizeK * cam.scale;
        if (size > maxSize) size = maxSize;
        else if (size < 0.35) size = 0.35; // 더 작아지면 픽셀에 안 걸려 깜빡인다

        const px = cam.px;
        const py = cam.py;
        if (px + size < 0 || px - size > w || py + size < 0 || py - size > h) continue;

        // 원근으로 이미 작아지지만, 거리에 따라 더 어두워져야 깊이가 읽힌다
        let alpha = s.bright * exposure;
        if (fade > 0) alpha *= fadeRef / (fadeRef + cam.pz * fade);
        if (alpha < 0.012) continue;
        if (alpha > 1) alpha = 1;

        ctx.globalAlpha = alpha;
        ctx.drawImage(spriteFor(s.t), px - size, py - size, size * 2, size * 2);

        drawn += 1;
        // 가산 합성이 실제로 건드리는 픽셀 수. 이게 이번 단계의 측정 대상이다
        pixels += size * size * 4 * dpr * dpr;
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      if (stats) {
        stats.drawMs = performance.now() - t0;
        stats.drawn = drawn;
        stats.megapixels = pixels / 1e6;
        stats.total = stars.length;
      }
    },

    destroy() {
      sprites.fill(null);
      bg = null;
    },
  };
}

/** t: 0 = 차갑고 어두운 주황, 1 = 뜨거운 청백 */
function bakeGlow(t) {
  const c = document.createElement('canvas');
  c.width = TEX;
  c.height = TEX;
  const g = c.getContext('2d');
  const half = TEX / 2;
  const hue = 20 + t * 200;

  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.09, `hsla(${hue}, 95%, 88%, 0.95)`);
  grad.addColorStop(0.22, `hsla(${hue}, 92%, 70%, 0.4)`);
  grad.addColorStop(0.55, `hsla(${hue}, 90%, 58%, 0.08)`);
  grad.addColorStop(1, `hsla(${hue}, 90%, 55%, 0)`);

  g.fillStyle = grad;
  g.fillRect(0, 0, TEX, TEX);
  return c;
}

/**
 * 배경은 특징 없는 그라디언트만 둔다.
 * 별을 배경에 그려 넣으면 카메라를 돌릴 때 그것만 안 움직여서 3D가 깨진다.
 */
function paintBackground(g, w, h) {
  g.fillStyle = '#01020a';
  g.fillRect(0, 0, w, h);

  const grad = g.createRadialGradient(
    w * 0.5, h * 0.5, 0,
    w * 0.5, h * 0.5, Math.max(w, h) * 0.72,
  );
  grad.addColorStop(0, 'rgba(28, 34, 74, 0.55)');
  grad.addColorStop(0.55, 'rgba(12, 14, 38, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
}

/** 성능 수치. 이번 단계에서 Canvas 2D의 한계를 정하는 근거가 된다 */
export function drawStats(ctx, w, h, stats, cam) {
  const lines = [
    `${stats.fps.toFixed(0)} fps   (프레임 ${stats.frameMs.toFixed(1)}ms)   ${stats.mode}`,
    `별 ${stats.drawn.toLocaleString()} / ${stats.total.toLocaleString()} 그림`,
    `위치 ${stats.moveMs.toFixed(2)}ms   그리기 ${stats.drawMs.toFixed(2)}ms`,
    // GPU가 조각을 얼마나 만들었는지는 CPU가 알 수 없다
    stats.megapixels < 0
      ? `거리 ${cam.distance.toFixed(0)}`
      : `가산 ${stats.megapixels.toFixed(1)} Mpx   거리 ${cam.distance.toFixed(0)}`,
  ];

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(4, 6, 14, 0.62)';
  ctx.fillRect(10, 10, 268, 20 + lines.length * 17);
  ctx.font = '12px ui-monospace, Consolas, monospace';
  ctx.textBaseline = 'top';
  for (let i = 0; i < lines.length; i += 1) {
    // 60fps를 못 내면 첫 줄만 빨갛게. 어디를 봐야 하는지 바로 보이게 한다
    ctx.fillStyle = i === 0 && stats.fps < 55 ? '#ff8a7a' : '#9fb4dd';
    ctx.fillText(lines[i], 20, 20 + i * 17);
  }
  ctx.restore();
}
