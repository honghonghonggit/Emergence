/**
 * B 농도를 픽셀로 옮긴다.
 *
 * 폴링 샌드와 같은 이유로 오프스크린을 한 장 거친다.
 * putImageData는 캔버스에 걸린 변환을 무시하므로, 메인 캔버스에 바로 찍으면
 * 셸이 걸어둔 DPR 배율이 안 먹어서 격자가 왼쪽 위 구석에 원래 크기로 박힌다.
 */

// 픽셀 하나를 Uint32로 쓰는 게 R·G·B·A를 따로 쓰는 것보다 빠르다. 대신 바이트 순서를 탄다
const LITTLE_ENDIAN = (() => {
  const probe = new Uint8Array(4);
  new Uint32Array(probe.buffer)[0] = 1;
  return probe[0] === 1;
})();

// 배경(B 없음) → 무늬 속(B 많음). 어두운 쪽을 길게 잡아야 무늬의 윤곽이 뚜렷하다
const RAMP = [
  [0.0, 10, 12, 20],
  [0.35, 24, 62, 112],
  [0.62, 58, 154, 190],
  [0.84, 176, 222, 214],
  [1.0, 255, 250, 236],
];

const LEVELS = 256;

function buildPalette() {
  const pal = new Uint32Array(LEVELS);
  for (let i = 0; i < LEVELS; i += 1) {
    const t = i / (LEVELS - 1);
    let s = 0;
    while (s < RAMP.length - 2 && t > RAMP[s + 1][0]) s += 1;
    const [t0, r0, g0, b0] = RAMP[s];
    const [t1, r1, g1, b1] = RAMP[s + 1];
    const u = (t - t0) / (t1 - t0);
    const r = Math.round(r0 + (r1 - r0) * u);
    const g = Math.round(g0 + (g1 - g0) * u);
    const b = Math.round(b0 + (b1 - b0) * u);
    pal[i] = LITTLE_ENDIAN
      ? (255 << 24) | (b << 16) | (g << 8) | r
      : (r << 24) | (g << 16) | (b << 8) | 255;
  }
  return pal;
}

const PALETTE = buildPalette();

export function createRenderer() {
  let off = null;
  let octx = null;
  let img = null;
  let buf = null;
  let cols = 0;
  let rows = 0;

  function ensure(c, r) {
    if (off && c === cols && r === rows) return;
    cols = c;
    rows = r;
    off = document.createElement('canvas');
    off.width = c;
    off.height = r;
    octx = off.getContext('2d');
    img = octx.createImageData(c, r);
    buf = new Uint32Array(img.data.buffer);
  }

  return {
    render(ctx, F, w, h, lo, hi) {
      if (F.cols === 0 || F.rows === 0) return;
      ensure(F.cols, F.rows);

      const b = F.b;
      const pal = PALETTE;
      // 나눗셈을 루프 밖으로 뺀다. 상한이 하한보다 낮으면 음수가 되어 색이 뒤집힌다
      const scale = (LEVELS - 1) / (hi - lo || 1e-6);

      for (let i = 0; i < buf.length; i += 1) {
        let t = (b[i] - lo) * scale;
        if (t < 0) t = 0;
        else if (t > LEVELS - 1) t = LEVELS - 1;
        buf[i] = pal[t | 0];
      }

      octx.putImageData(img, 0, 0);
      ctx.drawImage(off, 0, 0, w, h); // 여기선 보간을 켠 채로 둔다. 농도장이라 뭉개지는 편이 자연스럽다
    },

    destroy() {
      off = null;
      octx = null;
      img = null;
      buf = null;
      cols = 0;
      rows = 0;
    },
  };
}
