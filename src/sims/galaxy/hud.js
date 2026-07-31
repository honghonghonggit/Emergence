/**
 * 화면 정보 — 축척 막대와 추적 중인 항성의 제원.
 *
 * 축척이 10⁴ 범위라 "지금 얼마나 가까운지"가 화면만 봐서는 안 읽힌다.
 * 은하 전경이든 행성 옆이든 그림이 비슷하게 생겼기 때문이다.
 */

import { spectralClass } from './tint.js';
import { coreOf } from './orbit.js';

const NICE = [1, 2, 5];

export function drawHud(ctx, w, h, cam, v, follow) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.font = '12px ui-monospace, Consolas, monospace';
  ctx.textBaseline = 'alphabetic';

  drawScaleBar(ctx, w, h, cam, v);
  if (follow.active) drawFollow(ctx, w, h, v, follow);

  ctx.restore();
}

function drawScaleBar(ctx, w, h, cam, v) {
  // 목표 지점에서 화면 1px이 몇 world unit인지. 원근이라 깊이에 따라 달라지므로
  // 카메라가 보고 있는 거리를 기준으로 잡는다
  const perPx = cam.distance / cam.focal;
  const want = 140 * perPx;

  // 140px에 가장 가까운 1·2·5 × 10ⁿ
  const exp = Math.floor(Math.log10(want));
  const base = Math.pow(10, exp);
  let span = NICE[0] * base;
  for (const n of NICE) {
    if (Math.abs(n * base - want) < Math.abs(span - want)) span = n * base;
  }
  const px = span / perPx;

  const x = 16;
  const y = h - 22;

  ctx.strokeStyle = 'rgba(190, 214, 255, 0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y - 5);
  ctx.lineTo(x, y);
  ctx.lineTo(x + px, y);
  ctx.lineTo(x + px, y - 5);
  ctx.stroke();

  ctx.fillStyle = 'rgba(190, 214, 255, 0.85)';
  ctx.fillText(`${format(span)} unit`, x, y - 9);
  ctx.fillStyle = 'rgba(140, 165, 205, 0.9)';
  ctx.fillText(regime(cam.distance, v), x, y + 14);
}

/** 지금 어느 층을 보고 있는지. 축척 숫자만으로는 감이 안 온다 */
function regime(d, v) {
  if (d > v.diskRadius * 1.2) return '은하 전경';
  if (d > v.diskRadius * 0.25) return '나선팔';
  if (d > v.systemRange * 3.5) return '성간 공간';
  if (d > v.systemScale * 2.5) return '항성계 외곽';
  return '행성 궤도';
}

function drawFollow(ctx, w, h, v, f) {
  const lines = [
    `항성 #${f.index}`,
    `분광형    ${f.klass}형`,
    `중심 거리  ${format(f.radius)} unit`,
    `공전 주기  ${formatTime(f.period)}`,
    `행성      ${f.planets < 0 ? '가까이 가면 보임' : `${f.planets}개`}`,
  ];

  const bw = 178;
  const bh = 18 + lines.length * 17;
  const x = w - bw - 14;
  const y = 14;

  ctx.fillStyle = 'rgba(4, 6, 14, 0.62)';
  ctx.fillRect(x, y, bw, bh);
  ctx.fillStyle = 'rgba(127, 212, 255, 0.95)';
  ctx.textBaseline = 'top';
  for (let i = 0; i < lines.length; i += 1) {
    if (i === 1) ctx.fillStyle = 'rgba(180, 200, 235, 0.9)';
    ctx.fillText(lines[i], x + 12, y + 10 + i * 17);
  }
  ctx.textBaseline = 'alphabetic';
}

/** 추적 중인 항성의 제원. 은하 회전 곡선에서 바로 나온다 */
export function readFollow(out, star, pos, planets, v) {
  out.radius = Math.hypot(pos.x, pos.z);
  // Ω = v₀/(a+core)이므로 주기는 그 역수에 2π
  const omega = v.rotationSpeed / (star.a + coreOf(v));
  out.period = omega > 0 ? (Math.PI * 2) / omega : Infinity;
  out.klass = spectralClass(star.t);
  out.planets = planets;
  return out;
}

function format(x) {
  if (x >= 1000) return `${(x / 1000).toFixed(x >= 10000 ? 0 : 1)}k`;
  if (x >= 10) return x.toFixed(0);
  if (x >= 1) return x.toFixed(1);
  return x.toFixed(2);
}

function formatTime(s) {
  if (!Number.isFinite(s)) return '정지';
  if (s >= 60) return `${(s / 60).toFixed(1)}분`;
  return `${s.toFixed(1)}초`;
}
