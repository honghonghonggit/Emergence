/**
 * 3D 별 렌더링.
 *
 * 발광은 전부 가산 합성('lighter')이다. 가산은 그리는 순서가 결과를 바꾸지 않아서
 * 깊이 정렬이 필요 없다 — 3D인데 z-정렬을 안 해도 되는 이유가 이것이다.
 *
 * 발광 스프라이트는 sprites.js가 구워둔 것을 받아 쓴다. 항성계 레이어와 같은 것을
 * 공유해야 색이 어긋나지 않는다.
 */

import { drawSkyCanvas } from './sky.js';

export function createRenderer(sprites) {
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

  return {
    /** stats가 있으면 측정값을 채운다. 1단계의 목적이 이 숫자다 */
    render(ctx, w, h, stars, nebulae, sky, cam, values, stats) {
      ensure(ctx, w, h);

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(bg, 0, 0, w, h);

      const t0 = performance.now();
      // 그라디언트 위, 은하 아래. 순서가 곧 "배경"의 뜻이다
      drawSkyCanvas(ctx, sky, cam, w, h, values.skyBright);
      ctx.globalCompositeOperation = 'lighter';

      const sizeK = values.starSize;
      const exposure = values.exposure;
      const fade = values.depthFade;
      const maxSize = h * 1.2; // 별 하나가 화면을 뒤덮으면 채우기 비용이 폭발한다
      const fadeRef = cam.distance + values.diskRadius;

      let drawn = 0;
      let pixels = 0;

      // 성운도 같은 규칙으로 그린다. 스프라이트만 부드러운 것을 쓴다
      for (const group of [nebulae, stars]) {
        for (let i = 0; i < group.length; i += 1) {
          const s = group[i];
          if (!cam.project(s.x, s.y, s.z)) continue;

          const want = s.size * sizeK * cam.scale;
          let size = want;
          if (size > maxSize) size = maxSize;
          else if (size < 0.35) size = 0.35; // 더 작아지면 픽셀에 안 걸려 깜빡인다

          const px = cam.px;
          const py = cam.py;
          if (px + size < 0 || px - size > w || py + size < 0 || py - size > h) continue;

          // 원근으로 이미 작아지지만, 거리에 따라 더 어두워져야 깊이가 읽힌다
          let alpha = s.bright * exposure;
          if (fade > 0) alpha *= fadeRef / (fadeRef + cam.pz * fade);
          // 상한에 걸린 만큼 어둡게. 은하 안으로 들어갔을 때 화면이 타는 것을 막는다
          if (want > maxSize) alpha *= maxSize / want;
          if (alpha < 0.012) continue;
          if (alpha > 1) alpha = 1;

          ctx.globalAlpha = alpha;
          ctx.drawImage(sprites.star(s.t), px - size, py - size, size * 2, size * 2);

          drawn += 1;
          // 가산 합성이 실제로 건드리는 픽셀 수. 이게 이번 단계의 측정 대상이다
          pixels += size * size * 4 * dpr * dpr;
        }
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

    // 스프라이트는 이 렌더러 것이 아니라 빌려 쓰는 것이라 여기서 버리지 않는다
    destroy() {
      bg = null;
    },
  };
}

/**
 * 여기 구워두는 것은 그라디언트뿐이다. 화면 좌표에 고정된 그림이라
 * 카메라를 돌려도 안 움직인다 — 별을 여기 넣으면 3D가 깨지는 이유가 그것이다.
 * 배경 별은 sky.js가 천구에 두고 매 프레임 다시 그린다.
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
      ? `거리 ${cam.distance.toFixed(0)}   항성계 ${stats.systems}`
      : `가산 ${stats.megapixels.toFixed(1)} Mpx   항성계 ${stats.systems}`,
  ];
  if (stats.follow) lines.push(stats.follow);

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(4, 6, 14, 0.62)';
  ctx.fillRect(10, 10, 268, 20 + lines.length * 17);
  ctx.font = '12px ui-monospace, Consolas, monospace';
  ctx.textBaseline = 'top';
  for (let i = 0; i < lines.length; i += 1) {
    // 60fps를 못 내면 첫 줄만 빨갛게. 어디를 봐야 하는지 바로 보이게 한다
    if (i === 0) ctx.fillStyle = stats.fps < 55 ? '#ff8a7a' : '#9fb4dd';
    else if (stats.follow && i === lines.length - 1) ctx.fillStyle = '#7fd4ff';
    else ctx.fillStyle = '#9fb4dd';
    ctx.fillText(lines[i], 20, 20 + i * 17);
  }
  ctx.restore();
}
