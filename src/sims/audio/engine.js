/**
 * Web Audio 그래프의 생명주기.
 *
 * 이 프로젝트에서 정리가 가장 중요한 곳이다. 탭을 나갔는데 AudioContext가 살아 있으면
 * 다른 시뮬레이션을 보는 내내 소리가 나고, 마이크 트랙이 남으면 브라우저 표시등이 안 꺼진다.
 * 그래서 소리를 내는 모든 것을 이 파일 하나에 가둬두고 destroy()에서 전부 끊는다.
 *
 * 그래프는 소스에 따라 다르다.
 *   파일  : <audio> → MediaElementSource → analyser → gain → destination
 *   마이크 : MediaStreamSource → analyser (끝)
 * 마이크를 destination까지 이으면 스피커 소리가 다시 마이크로 들어가 하울링이 난다.
 * AnalyserNode는 출력에 연결하지 않아도 분석은 한다.
 */

export function createAudioEngine() {
  let ac = null;
  let analyser = null;
  let gain = null;
  let srcNode = null;
  let el = null; // HTMLAudioElement (파일 모드)
  let stream = null; // MediaStream (마이크 모드)
  let url = null; // createObjectURL로 만든 것. revoke 안 하면 파일이 메모리에 남는다

  // getUserMedia와 play()는 비동기다. 그 사이에 탭을 나가거나 다른 소스를 고르면
  // 늦게 도착한 결과가 이미 정리된 그래프를 되살린다. 세대 번호로 버린다
  let gen = 0;
  let dead = false;

  // 매 프레임 읽는 상태. 객체를 새로 만들지 않고 필드만 갱신한다
  const state = {
    mode: 'none', // none | file | mic
    label: '오디오 파일을 열거나 마이크를 켜세요',
    note: '',
    playing: false,
    ready: false,
  };

  let freq = new Uint8Array(1024);
  let wave = new Uint8Array(2048);

  function ensureContext() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    ac = new AC();

    analyser = ac.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.8;

    gain = ac.createGain();
    gain.connect(ac.destination);

    allocate();
    return ac;
  }

  /** 분석 배열은 fftSize에 묶여 있다. 크기가 바뀔 때만 다시 만든다 */
  function allocate() {
    if (freq.length !== analyser.frequencyBinCount) {
      freq = new Uint8Array(analyser.frequencyBinCount);
    }
    if (wave.length !== analyser.fftSize) {
      wave = new Uint8Array(analyser.fftSize);
    }
  }

  /**
   * 소리를 내는 것을 전부 끊는다. 새 소스를 물기 전에도, destroy에서도 여기를 지난다.
   * 순서가 중요하다 — 재생을 멈추고, 노드를 끊고, 그 다음 URL을 놓는다.
   */
  function clearSource() {
    gen += 1;

    if (el) {
      el.pause();
      // src를 비우고 load()까지 불러야 디코더가 파일을 놓는다. pause만으로는 물고 있다
      el.removeAttribute('src');
      el.load();
      el = null;
    }

    if (stream) {
      // 트랙을 멈추지 않으면 탭을 나가도 브라우저 마이크 표시등이 켜져 있다
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }

    srcNode?.disconnect();
    srcNode = null;
    analyser?.disconnect();

    if (url) {
      URL.revokeObjectURL(url);
      url = null;
    }

    state.mode = 'none';
    state.playing = false;
    state.ready = false;
  }

  async function loadFile(file) {
    clearSource();
    const my = gen;
    const c = ensureContext();

    state.label = file.name;
    state.note = '읽는 중…';

    url = URL.createObjectURL(file);
    el = new Audio();
    el.src = url;
    el.loop = true;

    // MediaElementSource를 만든 순간부터 이 요소의 소리는 그래프로만 나간다.
    // analyser를 destination까지 이어주지 않으면 아무 소리도 안 들린다
    srcNode = c.createMediaElementSource(el);
    srcNode.connect(analyser);
    analyser.connect(gain);
    state.mode = 'file';

    try {
      // 사용자 제스처(파일 선택) 안에서 불러야 suspended 상태가 풀린다
      await c.resume();
      await el.play();
      if (my !== gen || dead) return;
      state.playing = true;
      state.ready = true;
      state.note = '';
    } catch (err) {
      if (my !== gen || dead) return;
      state.note = `재생 실패: ${err.message}`;
    }
  }

  async function useMic() {
    clearSource();
    const my = gen;
    const c = ensureContext();

    state.label = '마이크';
    state.note = '권한 요청 중…';

    try {
      const got = await navigator.mediaDevices.getUserMedia({
        // 셋 다 켜져 있으면 브라우저가 소리를 다듬어버려서 파형이 밋밋해진다
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });

      // 기다리는 동안 탭을 나갔으면, 받은 트랙을 그 자리에서 멈춰야 표시등이 꺼진다
      if (my !== gen || dead) {
        for (const track of got.getTracks()) track.stop();
        return;
      }

      stream = got;
      srcNode = c.createMediaStreamSource(got);
      srcNode.connect(analyser); // analyser에서 끝. 스피커로 내보내면 하울링

      await c.resume();
      if (my !== gen || dead) return;
      state.mode = 'mic';
      state.playing = true;
      state.ready = true;
      state.note = '';
    } catch (err) {
      if (my !== gen || dead) return;
      state.label = '마이크를 못 열었습니다';
      state.note =
        err.name === 'NotAllowedError'
          ? '권한이 거부되었습니다'
          : err.name === 'NotFoundError'
            ? '입력 장치가 없습니다'
            : err.message;
    }
  }

  return {
    state,
    get freq() {
      return freq;
    },
    get wave() {
      return wave;
    },
    get sampleRate() {
      return ac?.sampleRate ?? 48000;
    },
    get binCount() {
      return freq.length;
    },

    loadFile,
    useMic,

    /** 파일 모드에서만 뜻이 있다. 마이크는 멈출 것이 없다 */
    toggle() {
      if (state.mode !== 'file' || !el) return;
      if (el.paused) {
        ac?.resume();
        el.play().catch(() => {});
        state.playing = true;
      } else {
        el.pause();
        state.playing = false;
      }
    },

    setVolume(v) {
      if (gain) gain.gain.value = v;
    },

    setFft(size) {
      if (!analyser || analyser.fftSize === size) return;
      analyser.fftSize = size;
      allocate();
    },

    setSmoothing(s) {
      if (analyser) analyser.smoothingTimeConstant = s;
    },

    /** 매 프레임. 배열은 재사용하므로 여기서 할당이 없다 */
    sample() {
      if (!analyser) return false;
      analyser.getByteFrequencyData(freq);
      analyser.getByteTimeDomainData(wave);
      return state.ready;
    },

    destroy() {
      dead = true;
      clearSource();
      gain?.disconnect();
      analyser = null;
      gain = null;
      // close()는 프라미스지만 기다릴 이유가 없다. 실패해도 할 수 있는 것이 없다
      ac?.close().catch(() => {});
      ac = null;
      state.label = '';
      state.note = '';
    },
  };
}
