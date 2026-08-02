/**
 * 격자를 픽셀로 옮긴다.
 *
 * 칸마다 fillRect를 부르면 12만 번의 드로우 콜이 된다.
 * ImageData 버퍼를 직접 채우고 putImageData 한 번으로 끝낸다.
 *
 * 다만 putImageData는 캔버스에 걸린 변환을 **무시한다**. 셸이 DPR 배율을 setTransform으로
 * 걸어두고 있으므로, 메인 캔버스에 바로 찍으면 격자가 왼쪽 위 구석에 원래 크기로 박힌다.
 * 격자 크기의 오프스크린 캔버스에 찍은 뒤 drawImage로 늘려야 배율과 DPR이 둘 다 맞는다.
 */

import { buildPalette } from './materials.js';

// 픽셀을 Uint32 하나로 쓰면 R·G·B·A를 따로 쓰는 것보다 빠르다. 대신 바이트 순서를 타므로 확인한다
const LITTLE_ENDIAN = (() => {
  const probe = new Uint8Array(4);
  new Uint32Array(probe.buffer)[0] = 1;
  return probe[0] === 1;
})();

const PALETTE = buildPalette(LITTLE_ENDIAN);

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
    render(ctx, W, w, h) {
      if (W.cols === 0 || W.rows === 0) return;
      ensure(W.cols, W.rows);

      const cells = W.cells;
      const shade = W.shade;
      const pal = PALETTE;
      // SHADES가 8이라서 << 3으로 곱셈을 대신한다
      for (let i = 0; i < buf.length; i += 1) {
        buf[i] = pal[(cells[i] << 3) | shade[i]];
      }

      octx.putImageData(img, 0, 0);
      // 칸 경계가 뭉개지면 격자를 볼 이유가 없다
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, w, h);
      ctx.imageSmoothingEnabled = true; // ctx는 다른 시뮬과 공유한다. 되돌려 둔다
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
