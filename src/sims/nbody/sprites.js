/**
 * 미리 구워두는 스프라이트.
 *
 * 발광에 매 프레임 createRadialGradient를 부르면 프레임 루프에서 객체를 만드는
 * 것이 된다. 천체 수가 500이면 프레임당 500개다. 색 단계별로 한 번만 굽고
 * drawImage로 찍는다.
 *
 * 처음 필요할 때 굽는다. 24단계를 미리 다 구우면 안 쓰는 색까지 만들게 되고,
 * 탭에 들어오는 첫 프레임이 그만큼 길어진다.
 */

// 색 단계 수. 질량 t(0~1)를 이만큼으로 양자화해서 스프라이트를 공유한다
const TINTS = 24;
const GLOW_TEX = 128; // 발광 스프라이트 한 변
const FLARE_TEX = 256;

export function createSprites() {
  const glows = new Array(TINTS).fill(null);
  let flare = null;

  return {
    /** 질량 단계별 발광. 중심이 흰빛이고 가장자리로 갈수록 고유색이 남는다 */
    glowFor(t) {
      const i = Math.min(TINTS - 1, Math.max(0, Math.round(t * (TINTS - 1))));
      if (glows[i]) return glows[i];

      const c = document.createElement('canvas');
      c.width = GLOW_TEX;
      c.height = GLOW_TEX;
      const g = c.getContext('2d');

      const mid = GLOW_TEX / 2;
      // index.js의 massColor와 같은 색상 범위다. 한쪽만 고치면 점과 발광의 색이 갈린다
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
    },

    /** 밝은 별에 붙는 십자 섬광. 흰색으로 구워두고 가산 합성으로 얹는다 */
    flareTex() {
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
    },

    destroy() {
      glows.fill(null);
      flare = null;
    },
  };
}
