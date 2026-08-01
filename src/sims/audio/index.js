/**
 * 오디오 비주얼라이저.
 *
 * 소리 → 숫자 → 힘 → 그림. 네 조각이 파일로 갈라져 있다.
 *   engine.js    Web Audio 그래프와 그 생명주기. 소리를 내는 것은 전부 여기 안에 있다
 *   analysis.js  FFT 배열을 로그 밴드·세 구간 요약·비트로 가공
 *   particles.js 그 숫자를 힘으로 받는 입자계 (N-body와 구조가 같다)
 *   stage.js     궤적 레이어와 블룸 합성
 *
 * 이 파일은 넷을 잇고 config 값을 나눠주기만 한다.
 */

import { readValues } from '../../core/config.js';
import { settings } from './settings.js';
import { createAudioEngine } from './engine.js';
import { createAnalysis } from './analysis.js';
import { createParticles } from './particles.js';
import { createStage } from './stage.js';
import { drawBands, drawIdle } from './bars.js';
import { drawWave } from './wave.js';
import { drawHud, drawBeatFlash } from './hud.js';

// 스펙트럼과 입자를 같이 볼 때 막대가 차지하는 화면 아래쪽 비율
const BARS_SHARE = 0.38;

export default function createAudio() {
  const engine = createAudioEngine();
  const analysis = createAnalysis();
  const particles = createParticles();
  const stage = createStage();

  let w = 0;
  let h = 0;

  function reseed(v) {
    particles.spawn(v.particleCount, w, h, v);
    stage.clearTrail();
  }

  return {
    name: '오디오 비주얼라이저',
    config: settings,

    init(ctx, width, height) {
      w = width;
      h = height;
      // AudioContext는 여기서 만들지 않는다. 사용자 제스처 없이 만들면 브라우저가 막고,
      // suspended 상태로 남아 파일을 골라도 소리가 안 난다. engine이 필요할 때 만든다
      // init은 값 객체를 받지 않으므로 선언에서 기본값을 뽑아 쓴다
      const v = readValues(settings);
      particles.spawn(v.particleCount, w, h, v);
    },

    update(dt, v) {
      engine.setVolume(v.volume);
      engine.setSmoothing(v.smoothing);
      engine.setFft(Number(v.fftSize));
      engine.sample();

      if (engine.state.ready) {
        analysis.update(dt, engine.freq, engine.sampleRate, v);
      } else {
        // 소리가 없어도 밴드 자리는 잡아둔다. 그래야 값이 전부 0인 채로 입자가
        // 고리로 모여드는 것이 보인다. 밴드가 아예 없으면 입자가 뿌려진 자리에 굳는다
        analysis.configure(v.bandCount, engine.binCount, engine.sampleRate, v.minHz, v.maxHz);
      }
      if (v.view !== 'bars') particles.update(dt, analysis.out, v, w, h);
    },

    render(ctx, v) {
      ctx.fillStyle = '#0d0f14';
      ctx.fillRect(0, 0, w, h);

      const s = engine.state;
      const a = analysis.out;

      if (v.view !== 'bars') {
        stage.render(ctx, w, h, particles, a, v);
        if (v.showWave) drawWave(ctx, w, h, engine.wave, v);
      }

      if (!s.ready) {
        drawIdle(ctx, w, h, s.label, s.note);
        return;
      }

      if (v.view !== 'particles') {
        // 스펙트럼만 볼 때는 화면 전체를, 같이 볼 때는 아래쪽 일부만 쓴다
        const share = v.view === 'bars' ? 1 : BARS_SHARE;
        ctx.save();
        ctx.translate(0, h * (1 - share));
        drawBands(ctx, w, h * share, a, engine.freq, engine.sampleRate, v);
        ctx.restore();
      }

      drawBeatFlash(ctx, w, h, a.pulse, v.flashStrength);
      if (v.showHud) drawHud(ctx, w, h, a, s, v);
    },

    resize(width, height) {
      // 비율을 유지한 채 옮긴다. 다시 뿌리면 꼬리가 끊겨 보인다
      particles.rescale(w, h, width, height);
      w = width;
      h = height;
      stage.clearTrail();
    },

    onConfigChange(key, value, v) {
      if (key === 'particleCount') reseed(v);
    },

    onAction(key, v) {
      if (key === 'mic') {
        // 소스가 바뀌면 비트 히스토리는 이전 소스의 볼륨을 기억하고 있다. 버려야 한다
        analysis.reset();
        engine.useMic();
      } else if (key === 'playPause') {
        engine.toggle();
      } else if (key === 'reseed') {
        reseed(v);
      }
    },

    onFile(key, file) {
      if (key !== 'track') return;
      analysis.reset();
      engine.loadFile(file);
    },

    onPointer(type, x, y, event) {
      const p = particles.pointer;
      if (type === 'down') {
        p.active = true;
        p.pull = event.button === 2; // 우클릭은 미는 대신 끌어당긴다
        p.x = x;
        p.y = y;
        return;
      }
      if (type === 'move' && p.active) {
        p.x = x;
        p.y = y;
        return;
      }
      // leave는 커서가 캔버스를 벗어난 것일 뿐 손을 뗀 것이 아니다. up에서만 끈다
      if (type === 'up') p.active = false;
    },

    onKey(key, event, v) {
      if (key === 'r' || key === 'R') reseed(v);
    },

    destroy() {
      // 소리를 내는 것은 전부 engine 안에 있다. 여기서 새면 다른 탭에서도 소리가 난다
      engine.destroy();
      particles.destroy();
      stage.destroy();
    },
  };
}
