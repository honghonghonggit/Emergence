/**
 * 오디오 비주얼라이저.
 *
 * 2단계 — 로그 밴드 분할, 비대칭 스무딩, 비트 감지까지.
 * 입자 시각화는 다음 단계에서 얹는다.
 */

import { settings } from './settings.js';
import { createAudioEngine } from './engine.js';
import { createAnalysis } from './analysis.js';
import { drawBands, drawIdle } from './bars.js';
import { drawHud, drawBeatFlash } from './hud.js';

export default function createAudio() {
  const engine = createAudioEngine();
  const analysis = createAnalysis();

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

    update(dt, v) {
      engine.setVolume(v.volume);
      engine.setSmoothing(v.smoothing);
      engine.setFft(Number(v.fftSize));
      engine.sample();
      if (engine.state.ready) analysis.update(dt, engine.freq, engine.sampleRate, v);
    },

    render(ctx, v) {
      ctx.fillStyle = '#0d0f14';
      ctx.fillRect(0, 0, w, h);

      const s = engine.state;
      if (!s.ready) {
        drawIdle(ctx, w, h, s.label, s.note);
        return;
      }

      const a = analysis.out;
      drawBands(ctx, w, h, a, engine.freq, engine.sampleRate, v);
      drawBeatFlash(ctx, w, h, a.pulse, v.flashStrength);
      if (v.showHud) drawHud(ctx, w, h, a, s, v);
    },

    resize(width, height) {
      w = width;
      h = height;
    },

    onAction(key) {
      if (key === 'mic') {
        // 소스가 바뀌면 비트 히스토리는 이전 소스의 볼륨을 기억하고 있다. 버려야 한다
        analysis.reset();
        engine.useMic();
      } else if (key === 'playPause') {
        engine.toggle();
      }
    },

    onFile(key, file) {
      if (key !== 'track') return;
      analysis.reset();
      engine.loadFile(file);
    },

    destroy() {
      // 소리를 내는 것은 전부 engine 안에 있다. 여기서 새면 다른 탭에서도 소리가 난다
      engine.destroy();
    },
  };
}
