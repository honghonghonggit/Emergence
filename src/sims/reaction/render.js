/**
 * B 농도를 픽셀로 옮긴다 (CPU 경로).
 *
 * 폴링 샌드와 같은 이유로 오프스크린을 한 장 거친다.
 * putImageData는 캔버스에 걸린 변환을 무시하므로, 메인 캔버스에 바로 찍으면
 * 셸이 걸어둔 DPR 배율이 안 먹어서 격자가 왼쪽 위 구석에 원래 크기로 박힌다.
 *
 * GPU 경로도 격자 크기로 그린 뒤 drawImage로 늘린다. 확대 방식까지 같아야
 * 두 엔진의 차이가 계산에만 남는다.
 */

import { PALETTE_U32, LEVELS } from './palette.js';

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
      const pal = PALETTE_U32;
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
