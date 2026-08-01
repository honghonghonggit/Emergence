/**
 * 오디오 비주얼라이저.
 *
 * 1단계 — 소리를 실제로 받아서 가공 없이 막대로 그린다.
 * 신호 가공(로그 구간·비트 감지)과 입자 시각화는 다음 단계에서 얹는다.
 */

import { settings } from './settings.js';
import { createAudioEngine } from './engine.js';
import { drawBars, drawIdle } from './bars.js';

export default function createAudio() {
  const engine = createAudioEngine();

  let w = 0;
  let h = 0;

  return {
    name: '오디오 비주얼라이저',
    config: settings,

    init(ctx, width, height) {
      w = width;
      h = height;
      // AudioContext는 여기서 만들지 않는다. 사용자 제스처 없이 만들면 브라우저가 막고,
      // suspended 상태로 남아 파일을 골라도 소리가 안 난다. engine이 필요할 때 만든다
    },

    update(dt, values) {
      engine.setVolume(values.volume);
      engine.setSmoothing(values.smoothing);
      engine.setFft(Number(values.fftSize));
      engine.sample();
    },

    render(ctx, values) {
      ctx.fillStyle = '#0d0f14';
      ctx.fillRect(0, 0, w, h);

      const s = engine.state;
      if (!s.ready) {
        drawIdle(ctx, w, h, s.label, s.note);
        return;
      }

      drawBars(ctx, w, h, engine.freq, engine.sampleRate, values.barGain);

      ctx.fillStyle = '#7d8598';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(`${s.label}${s.playing ? '' : ' (일시정지)'}`, 6, 18);
    },

    resize(width, height) {
      w = width;
      h = height;
    },

    onAction(key) {
      if (key === 'mic') engine.useMic();
      else if (key === 'playPause') engine.toggle();
    },

    onFile(key, file) {
      if (key === 'track') engine.loadFile(file);
    },

    destroy() {
      // 소리를 내는 것은 전부 engine 안에 있다. 여기서 새면 다른 탭에서도 소리가 난다
      engine.destroy();
    },
  };
}
