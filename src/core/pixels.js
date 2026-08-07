/**
 * 격자를 픽셀로 옮기는 오프스크린 한 장.
 *
 * 격자 시뮬레이션(폴링 샌드, 반응확산)이 똑같은 것을 각자 들고 있었다.
 * 칸마다 fillRect를 부르면 12만 번의 드로우 콜이 되므로, ImageData 버퍼를
 * 직접 채우고 putImageData 한 번으로 끝낸다.
 *
 * 오프스크린을 한 장 거치는 이유가 핵심이다. **putImageData는 캔버스에 걸린
 * 변환을 무시한다.** 셸이 DPR 배율을 setTransform으로 걸어두므로, 메인 캔버스에
 * 바로 찍으면 격자가 왼쪽 위 구석에 원래 크기로 박힌다. 격자 크기의 오프스크린에
 * 찍은 뒤 drawImage로 늘려야 배율과 DPR이 둘 다 맞는다.
 */

// 픽셀 하나를 Uint32로 쓰는 게 R·G·B·A를 따로 쓰는 것보다 빠르다. 대신 바이트 순서를 탄다
export const LITTLE_ENDIAN = (() => {
  const probe = new Uint8Array(4);
  new Uint32Array(probe.buffer)[0] = 1;
  return probe[0] === 1;
})();

/** RGBA 네 값을 위 순서에 맞는 Uint32 픽셀 하나로 굽는다 */
export function packRGBA(r, g, b, a = 255) {
  return LITTLE_ENDIAN
    ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
    : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}

export function createPixelSurface() {
  let off = null;
  let octx = null;
  let img = null;
  let buf = null;
  let cols = 0;
  let rows = 0;

  return {
    /** 칸 수만큼 Uint32 픽셀이 들어가는 배열. ensure 뒤에 읽는다 */
    get buf() {
      return buf;
    },

    ensure(c, r) {
      if (off && c === cols && r === rows) return;
      cols = c;
      rows = r;
      off = document.createElement('canvas');
      off.width = c;
      off.height = r;
      octx = off.getContext('2d');
      img = octx.createImageData(c, r);
      buf = new Uint32Array(img.data.buffer);
    },

    /**
     * 채운 버퍼를 화면 크기로 늘려 얹는다.
     * `smooth`는 격자마다 답이 다르다 — 칸이 보여야 하는 쪽은 꺼야 하고,
     * 농도장인 쪽은 켜야 뭉개지는 편이 자연스럽다.
     */
    blit(ctx, w, h, smooth) {
      if (!off) return;
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = smooth;
      ctx.drawImage(off, 0, 0, w, h);
      ctx.imageSmoothingEnabled = true; // ctx는 시뮬레이션끼리 공유한다. 되돌려 둔다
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
