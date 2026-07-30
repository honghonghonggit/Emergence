/**
 * N-body 렌더링.
 *
 * 레이어를 셋으로 나눈다.
 *   배경  — 성운과 별. 크기나 파라미터가 바뀔 때만 다시 그린다
 *   궤적  — 누적된다. destination-out으로 알파만 깎아서 배경을 건드리지 않는다
 *   천체  — 매 프레임. 발광은 가산 합성(lighter)이라 겹칠수록 밝아진다
 *
 * 발광에 매 프레임 createRadialGradient를 부르면 프레임 루프에서 객체를 만드는 것이
 * 되므로, 색 단계별로 스프라이트를 미리 구워두고 drawImage로 찍는다.
 */

const TAU = Math.PI * 2;

// 색 단계 수. 질량 t(0~1)를 이만큼으로 양자화해서 스프라이트를 공유한다
const TINTS = 24;
const GLOW_TEX = 128; // 발광 스프라이트 한 변
const FLARE_TEX = 256;

export function createRenderer() {
  let bg = null;
  let trail = null;
  let trailCtx = null;
  let layerW = 0;
  let layerH = 0;
  let dpr = 1;

  // 배경을 다시 구워야 하는지. 크기나 성운/별 파라미터가 바뀌면 켜진다
  let bgDirty = true;
  let bgStars = -1;
  let bgNebula = -1;

  const glows = new Array(TINTS).fill(null);
  let flare = null;

  function layer(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas: c, ctx: g };
  }

  function ensure(ctx, w, h, values) {
    // 셸이 캔버스에 걸어둔 DPR 배율을 그대로 읽는다. 레이어도 같은 해상도로 만들어야
    // 확대되면서 흐려지지 않는다
    const nextDpr = ctx.getTransform().a || 1;

    if (w !== layerW || h !== layerH || nextDpr !== dpr) {
      dpr = nextDpr;
      layerW = w;
      layerH = h;
      const t = layer(w, h);
      trail = t.canvas;
      trailCtx = t.ctx;
      bgDirty = true;
    }

    if (values.starCount !== bgStars || values.nebula !== bgNebula) {
      bgStars = values.starCount;
      bgNebula = values.nebula;
      bgDirty = true;
    }

    if (bgDirty) {
      const b = layer(w, h);
      paintBackground(b.ctx, w, h, values);
      bg = b.canvas;
      bgDirty = false;
    }
  }

  /** 질량 단계별 발광 스프라이트. 중심이 흰빛이고 가장자리로 갈수록 고유색이 남는다 */
  function glowFor(t) {
    const i = Math.min(TINTS - 1, Math.max(0, Math.round(t * (TINTS - 1))));
    if (glows[i]) return glows[i];

    const c = document.createElement('canvas');
    c.width = GLOW_TEX;
    c.height = GLOW_TEX;
    const g = c.getContext('2d');

    const mid = GLOW_TEX / 2;
    const hue = 210 - (i / (TINTS - 1)) * 170;
    const grad = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
    grad.addColorStop(0, `hsla(${hue} 100% 92% / 0.95)`);
    grad.addColorStop(0.12, `hsla(${hue} 95% 72% / 0.55)`);
    grad.addColorStop(0.35, `hsla(${hue} 90% 55% / 0.18)`);
    grad.addColorStop(1, `hsla(${hue} 90% 45% / 0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, GLOW_TEX, GLOW_TEX);

    glows[i] = c;
    return c;
  }

  /** 밝은 별에 붙는 십자 섬광. 흰색으로 구워두고 가산 합성으로 얹는다 */
  function flareTex() {
    if (flare) return flare;

    const c = document.createElement('canvas');
    c.width = FLARE_TEX;
    c.height = FLARE_TEX;
    const g = c.getContext('2d');
    const mid = FLARE_TEX / 2;

    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k += 1) {
      // 가로 한 줄, 세로 한 줄. 가운데가 밝고 끝으로 갈수록 사라진다
      const grad = k === 0
        ? g.createLinearGradient(0, mid, FLARE_TEX, mid)
        : g.createLinearGradient(mid, 0, mid, FLARE_TEX);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      if (k === 0) g.fillRect(0, mid - 1.5, FLARE_TEX, 3);
      else g.fillRect(mid - 1.5, 0, 3, FLARE_TEX);
    }

    flare = c;
    return c;
  }

  return {
    render(ctx, w, h, bodies, values, drag) {
      ensure(ctx, w, h, values);

      // ---- 궤적 레이어 ----
      // source-over로 어두운 색을 덮으면 궤적이 배경색 쪽으로 물든다.
      // destination-out은 색을 안 건드리고 알파만 깎아서, 아래 배경이 그대로 비친다
      trailCtx.globalCompositeOperation = 'destination-out';
      trailCtx.fillStyle = `rgba(0,0,0,${values.trailFade})`;
      trailCtx.fillRect(0, 0, w, h);

      trailCtx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        trailCtx.beginPath();
        trailCtx.arc(b.x, b.y, Math.max(0.4, b.r * values.sizeScale * 0.55), 0, TAU);
        trailCtx.fillStyle = b.color;
        trailCtx.fill();
      }

      // ---- 합성 ----
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(bg, 0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = values.trailBrightness;
      ctx.drawImage(trail, 0, 0, w, h);
      ctx.globalAlpha = 1;

      // ---- 천체 ----
      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        const core = b.r * values.sizeScale;
        const reach = core * values.glowScale;

        ctx.drawImage(glowFor(b.t), b.x - reach, b.y - reach, reach * 2, reach * 2);

        // 별급으로 무거운 천체에만 섬광. 전부에 붙이면 화면이 하얗게 뜬다
        if (b.t >= 0.999 && values.flare > 0) {
          // 배율을 키우면 섬광이 길어지는 대신 큰 사각형을 통째로 가산 합성하게 된다.
          // 화면 절반만 한 스프라이트를 매 프레임 찍으면 채우기 비용이 급격히 는다
          const f = core * values.glowScale * 2.5;
          ctx.globalAlpha = values.flare;
          ctx.drawImage(flareTex(), b.x - f, b.y - f, f * 2, f * 2);
          ctx.globalAlpha = 1;
        }
      }

      // 핵은 발광 위에 또렷하게. 가산 합성이라 중심이 흰빛으로 뜬다
      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * values.sizeScale, 0, TAU);
        ctx.fillStyle = b.color;
        ctx.fill();
      }

      ctx.globalCompositeOperation = 'source-over';

      if (drag.active) {
        ctx.strokeStyle = '#ffb066';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(drag.x, drag.y);
        ctx.lineTo(drag.toX, drag.toY);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(drag.x, drag.y, Math.cbrt(values.throwMass) * 1.6 * values.sizeScale, 0, TAU);
        ctx.stroke();
      }

      if (values.showVectors) {
        ctx.strokeStyle = 'rgba(150, 200, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < bodies.length; i += 1) {
          const b = bodies[i];
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x + b.vx * values.vectorScale, b.y + b.vy * values.vectorScale);
        }
        ctx.stroke();
      }
    },

    /** 배치를 새로 만들 때 남아있던 꼬리를 지운다 */
    clearTrail() {
      if (!trailCtx) return;
      trailCtx.globalCompositeOperation = 'source-over';
      trailCtx.clearRect(0, 0, layerW, layerH);
    },

    destroy() {
      // 캔버스 백버퍼는 참조를 끊어야 GC가 가져간다
      bg = null;
      trail = null;
      trailCtx = null;
      flare = null;
      glows.fill(null);
    },
  };
}

/**
 * 성운은 큰 반경의 방사형 그라디언트를 낮은 알파로 여러 장 겹쳐서 만든다.
 * 한 장만 크게 그리면 풍선처럼 보이고, 겹쳐야 구름처럼 뭉친다.
 */
function paintBackground(g, w, h, values) {
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#04050b';
  g.fillRect(0, 0, w, h);

  const min = Math.min(w, h);
  const hues = [252, 268, 288, 205, 178, 320];

  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 34; i += 1) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = min * (0.1 + Math.random() * 0.45);
    const hue = hues[(Math.random() * hues.length) | 0];
    const a = 0.055 * values.nebula * (0.35 + Math.random() * 0.65);

    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `hsla(${hue} 75% 58% / ${a})`);
    grad.addColorStop(0.45, `hsla(${hue} 80% 42% / ${a * 0.45})`);
    grad.addColorStop(1, `hsla(${hue} 80% 32% / 0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }

  // 어두운 먼지 띠. 밝은 성운만 겹치면 전체가 균일하게 떠서 깊이가 안 생긴다
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 14; i += 1) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = min * (0.08 + Math.random() * 0.3);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.3 * values.nebula;
    grad.addColorStop(0, `rgba(3, 4, 10, ${a})`);
    grad.addColorStop(1, 'rgba(3, 4, 10, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }

  // 배경별
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < values.starCount; i += 1) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const big = Math.random() > 0.92;
    const r = big ? 0.9 + Math.random() * 1.1 : 0.35 + Math.random() * 0.6;
    const a = (big ? 0.55 : 0.2) + Math.random() * 0.45;
    const hue = 200 + Math.random() * 60;

    g.fillStyle = `hsla(${hue} 35% 93% / ${a})`;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }

  // 유난히 밝은 몇 개에만 헤일로를 붙인다
  const bright = Math.round(values.starCount / 90);
  for (let i = 0; i < bright; i += 1) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 4 + Math.random() * 9;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(220, 235, 255, 0.5)');
    grad.addColorStop(1, 'rgba(190, 215, 255, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }

  g.globalCompositeOperation = 'source-over';
}
