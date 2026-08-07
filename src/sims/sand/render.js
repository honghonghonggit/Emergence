/**
 * 격자를 픽셀로 옮긴다.
 *
 * 오프스크린을 거치는 이유와 Uint32로 쓰는 이유는 core/pixels.js에 적어뒀다.
 * 여기 남은 것은 "칸 하나가 무슨 색인가"뿐이다.
 */

import { createPixelSurface } from '../../core/pixels.js';
import { buildPalette } from './materials.js';

const PALETTE = buildPalette();

export function createRenderer() {
  const surface = createPixelSurface();

  return {
    render(ctx, W, w, h) {
      if (W.cols === 0 || W.rows === 0) return;
      surface.ensure(W.cols, W.rows);

      const buf = surface.buf;
      const cells = W.cells;
      const shade = W.shade;
      const pal = PALETTE;
      // SHADES가 8이라서 << 3으로 곱셈을 대신한다
      for (let i = 0; i < buf.length; i += 1) {
        buf[i] = pal[(cells[i] << 3) | shade[i]];
      }

      // 칸 경계가 뭉개지면 격자를 볼 이유가 없다
      surface.blit(ctx, w, h, false);
    },

    destroy() {
      surface.destroy();
    },
  };
}
