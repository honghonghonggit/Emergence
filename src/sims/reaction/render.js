/**
 * B 농도를 픽셀로 옮긴다 (CPU 경로).
 *
 * 오프스크린을 거치는 이유는 core/pixels.js에 적어뒀다.
 * GPU 경로도 격자 크기로 그린 뒤 drawImage로 늘린다. 확대 방식까지 같아야
 * 두 엔진의 차이가 계산에만 남는다.
 */

import { createPixelSurface } from '../../core/pixels.js';
import { PALETTE_U32, LEVELS } from './palette.js';

export function createRenderer() {
  const surface = createPixelSurface();

  return {
    render(ctx, F, w, h, lo, hi) {
      if (F.cols === 0 || F.rows === 0) return;
      surface.ensure(F.cols, F.rows);

      const buf = surface.buf;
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

      // 여기선 보간을 켠 채로 둔다. 농도장이라 뭉개지는 편이 자연스럽다
      surface.blit(ctx, w, h, true);
    },

    destroy() {
      surface.destroy();
    },
  };
}
