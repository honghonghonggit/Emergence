/**
 * 항성계 레이어 — 은하를 다 그린 뒤 Canvas 2D로 위에 얹는다.
 *
 * 항성계는 많아야 스물몇 개, 행성은 다 합쳐도 200개 남짓이라 GPU로 보낼 이유가 없다.
 * 오히려 궤도 선처럼 얇은 선은 Canvas 2D가 편하다.
 *
 * 은하 별은 gl_PointSize에 구현 상한이 있어서 아주 가까이 가면 잘린다.
 * 가까운 항성만큼은 여기서 다시 그리므로 그 문제가 드러나지 않는다.
 */

import { planetAt, liftInto } from './system.js';
import { PLANET_LIGHT } from './sprites.js';

const RING_STEPS = 56;
const TAU = Math.PI * 2;

export function createSystemLayer(sprites) {
  // 프레임 루프에서 객체를 만들지 않기 위한 작업용 자리
  const world = { x: 0, y: 0, z: 0 };
  const star = { x: 0, y: 0, visible: false };

  function drawRings(ctx, cam, slot, alpha) {
    ctx.strokeStyle = `rgba(150, 190, 255, ${(0.28 * alpha).toFixed(3)})`;
    ctx.lineWidth = 1;

    for (let i = 0; i < slot.planetCount; i += 1) {
      const r = slot.planets[i].r;
      ctx.beginPath();
      let started = false;
      for (let k = 0; k <= RING_STEPS; k += 1) {
        const th = (k / RING_STEPS) * TAU;
        liftInto(slot, r * Math.cos(th), r * Math.sin(th), world);
        if (!cam.project(world.x, world.y, world.z)) {
          // 카메라 뒤로 넘어간 구간은 이어 그리면 화면을 가로지르는 선이 된다
          started = false;
          continue;
        }
        if (started) ctx.lineTo(cam.px, cam.py);
        else {
          ctx.moveTo(cam.px, cam.py);
          started = true;
        }
      }
      ctx.stroke();
    }
  }

  return {
    /**
     * 추적 중인 항성 표시. LOD와 무관하게 그린다 —
     * 은하 전경에서 클릭하고 날아가는 동안에도 어디로 가는지 보여야 한다.
     */
    marker(ctx, cam, x, y, z, pulse) {
      if (!cam.project(x, y, z)) return;
      const r = 14 + 3 * Math.sin(pulse * 3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(120, 210, 255, 0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cam.px, cam.py, r, 0, TAU);
      ctx.stroke();
      // 십자 눈금. 원만 있으면 항성이 클 때 테두리에 묻힌다
      ctx.beginPath();
      for (let k = 0; k < 4; k += 1) {
        const a = (k * TAU) / 4;
        ctx.moveTo(cam.px + Math.cos(a) * (r + 4), cam.py + Math.sin(a) * (r + 4));
        ctx.lineTo(cam.px + Math.cos(a) * (r + 10), cam.py + Math.sin(a) * (r + 10));
      }
      ctx.stroke();
      ctx.restore();
    },

    /** alpha는 LOD 페이드. 0이면 아무것도 안 그린다 */
    render(ctx, cam, slots, count, v, alpha, time) {
      if (count === 0 || alpha <= 0.002) return;

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;

      // 궤도 선은 멀리서부터 나타나고, 행성은 더 가까워져야 보인다
      if (v.orbitRings && alpha > 0.06) {
        for (let n = 0; n < count; n += 1) drawRings(ctx, cam, slots[n], alpha);
      }

      // 항성의 발광. 은하 렌더러가 그린 점 위에 겹쳐서 제대로 된 크기로 덮는다
      for (let n = 0; n < count; n += 1) {
        const slot = slots[n];
        if (!cam.project(slot.x, slot.y, slot.z)) continue;
        const halo = Math.max(3, v.systemScale * 0.16 * cam.scale);
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites.star(0.72), cam.px - halo, cam.py - halo, halo * 2, halo * 2);
      }
      ctx.globalAlpha = 1;

      // 행성은 반사체다. 가산으로 그리면 배경이 비쳐서 유리구슬이 된다
      ctx.globalCompositeOperation = 'source-over';
      const planetAlpha = Math.max(0, (alpha - 0.25) / 0.75);
      if (planetAlpha <= 0.002) {
        ctx.globalCompositeOperation = 'source-over';
        return;
      }

      for (let n = 0; n < count; n += 1) {
        const slot = slots[n];
        star.visible = cam.project(slot.x, slot.y, slot.z);
        star.x = cam.px;
        star.y = cam.py;

        for (let i = 0; i < slot.planetCount; i += 1) {
          const p = slot.planets[i];
          planetAt(slot, p, time, v.systemSpeed);
          if (!cam.project(p.x, p.y, p.z)) continue;

          const rad = Math.max(1, p.size * cam.scale);
          const px = cam.px;
          const py = cam.py;
          if (px + rad < 0 || px - rad > cam.cx * 2 || py + rad < 0 || py - rad > cam.cy * 2) continue;

          ctx.globalAlpha = planetAlpha;
          if (rad < 1.6 || !star.visible) {
            // 몇 픽셀짜리를 회전시켜 봐야 안 보인다. 변환 비용만 든다
            ctx.drawImage(sprites.planet(p.kind), px - rad, py - rad, rad * 2, rad * 2);
            continue;
          }

          // 스프라이트의 빛은 왼쪽 위에서 온다. 항성 쪽을 보도록 되돌려 돌린다
          const lit = Math.atan2(star.y - py, star.x - px) - PLANET_LIGHT;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(lit);
          ctx.drawImage(sprites.planet(p.kind), -rad, -rad, rad * 2, rad * 2);
          ctx.restore();
        }
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}
