/**
 * 입자 렌더링.
 *
 * 레이어가 둘이다.
 *   궤적 — 누적된다. destination-out으로 알파만 깎아서 아래 배경을 물들이지 않는다
 *   합성 — 궤적을 한 번은 그대로, 한 번은 흐리게 겹쳐서 번짐(블룸)을 만든다
 *
 * 입자마다 createRadialGradient를 부르면 프레임 루프에서 객체를 만드는 것이 되므로,
 * 색 단계별로 점 스프라이트를 미리 구워두고 drawImage로 찍는다.
 */

const TINTS = 32; // 색 단계 수. 밴드 위치 0~1을 이만큼으로 양자화해 스프라이트를 공유한다
const DOT_TEX = 48;

// 팔레트는 색상(hue)만 정한다. 밝기는 그 순간의 세기가 정하므로 여기서 안 건드린다
const PALETTES = {
  spectrum: (t) => 215 - t * 250, // 파랑 → 청록 → 자홍. 스펙트럼 막대와 같은 색 규칙
  ember: (t) => 8 + t * 52, // 붉은 → 주황 → 노랑
  ice: (t) => 195 + t * 55, // 청록 → 파랑 → 보라
  aurora: (t) => 140 + t * 120, // 초록 → 청록 → 파랑
};

export function createStage() {
  let trail = null;
  let trailCtx = null;
  let lw = 0;
  let lh = 0;
  let dpr = 1;

  const dots = new Array(TINTS).fill(null);
  let dotPalette = '';

  function layer(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas: c, ctx: g };
  }

  function ensure(ctx, w, h, palette) {
    // 셸이 캔버스에 걸어둔 DPR 배율을 그대로 읽는다. 레이어가 저해상도면 확대되며 흐려진다
    const next = ctx.getTransform().a || 1;
    if (w !== lw || h !== lh || next !== dpr) {
      dpr = next;
      lw = w;
      lh = h;
      const t = layer(w, h);
      trail = t.canvas;
      trailCtx = t.ctx;
    }
    if (palette !== dotPalette) {
      dotPalette = palette;
      dots.fill(null); // 팔레트가 바뀌면 구워둔 스프라이트를 버린다
    }
  }

  /** 중심이 흰빛이고 가장자리로 갈수록 고유색만 남는 점 */
  function dotFor(t) {
    let i = Math.round(t * (TINTS - 1));
    if (i < 0) i = 0;
    else if (i > TINTS - 1) i = TINTS - 1;
    if (dots[i]) return dots[i];

    const c = document.createElement('canvas');
    c.width = DOT_TEX;
    c.height = DOT_TEX;
    const g = c.getContext('2d');
    const mid = DOT_TEX / 2;
    const hue = (PALETTES[dotPalette] ?? PALETTES.spectrum)(i / (TINTS - 1));

    const grad = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
    grad.addColorStop(0, `hsla(${hue} 100% 94% / 1)`);
    grad.addColorStop(0.18, `hsla(${hue} 95% 70% / 0.72)`);
    grad.addColorStop(0.45, `hsla(${hue} 92% 55% / 0.2)`);
    grad.addColorStop(1, `hsla(${hue} 90% 50% / 0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, DOT_TEX, DOT_TEX);

    dots[i] = c;
    return c;
  }

  return {
    render(ctx, w, h, p, a, v) {
      ensure(ctx, w, h, v.palette);

      // ---- 궤적 ----
      // source-over로 어두운 색을 덮으면 궤적이 배경색 쪽으로 물든다.
      // destination-out은 색을 안 건드리고 알파만 깎는다
      trailCtx.globalCompositeOperation = 'destination-out';
      trailCtx.fillStyle = `rgba(0,0,0,${v.trailFade})`;
      trailCtx.fillRect(0, 0, w, h);

      trailCtx.globalCompositeOperation = 'lighter';
      const min = Math.min(w, h);
      const size = v.dotSize * (min / 720);
      const n = p.count;
      const px = p.px;
      const py = p.py;
      const tint = p.tint;
      const load = p.load;

      for (let i = 0; i < n; i += 1) {
        // 세기가 클수록 굵게. 조용해도 완전히 사라지지는 않게 바닥을 둔다
        const r = size * (0.55 + load[i] * 1.6 + a.pulse * v.beatSwell);
        const x = px[i];
        const y = py[i];
        // 화면 밖은 그리지 않는다. 비트로 튕겨 나간 입자가 많을 때 채우기 비용을 아낀다
        if (x + r < 0 || x - r > w || y + r < 0 || y - r > h) continue;
        trailCtx.drawImage(dotFor(tint[i]), x - r, y - r, r * 2, r * 2);
      }

      // ---- 합성 ----
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(trail, 0, 0, w, h);

      // 블룸. 같은 레이어를 흐리게 한 번 더 가산으로 얹는다.
      // filter를 지원하지 않는 브라우저에서는 흐려지지 않은 채 밝아지기만 한다
      if (v.bloom > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = v.bloom;
        ctx.filter = `blur(${(min * 0.012).toFixed(1)}px)`;
        ctx.drawImage(trail, 0, 0, w, h);
        ctx.filter = 'none';
        ctx.globalAlpha = 1;
      }

      ctx.globalCompositeOperation = 'source-over';
    },

    /** 곡을 바꾸거나 입자를 다시 뿌릴 때. 이전 꼬리가 남으면 새 모양과 섞인다 */
    clearTrail() {
      if (!trailCtx) return;
      trailCtx.globalCompositeOperation = 'source-over';
      trailCtx.clearRect(0, 0, lw, lh);
    },

    destroy() {
      // 캔버스 백버퍼는 참조를 끊어야 GC가 가져간다
      trail = null;
      trailCtx = null;
      dots.fill(null);
      lw = 0;
      lh = 0;
    },
  };
}

export const PALETTE_OPTIONS = [
  { value: 'spectrum', label: '스펙트럼 (파랑→자홍)' },
  { value: 'ember', label: '불꽃 (붉은→노랑)' },
  { value: 'ice', label: '얼음 (청록→보라)' },
  { value: 'aurora', label: '오로라 (초록→파랑)' },
];
