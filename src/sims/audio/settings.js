/**
 * config 선언.
 *
 * 이 시뮬레이션은 "돌아가는 것"보다 "매핑을 어떻게 잡느냐"가 전부라
 * 눈에 보이는 결과에 관여하는 숫자는 하나도 코드에 박아두지 않는다.
 */

export const settings = {
  track: {
    file: '♪  오디오 파일 열기',
    accept: 'audio/*',
    hint: '고르면 바로 재생하고 반복한다. 파일은 브라우저 안에서만 읽고 어디로도 보내지 않는다',
  },
  mic: {
    action: '🎤  마이크 입력',
    hint: 'localhost나 HTTPS에서만 열린다. 마이크는 스피커로 내보내지 않는다(하울링)',
  },
  playPause: {
    action: '⏯  재생 / 일시정지',
    hint: '파일 모드에서만 뜻이 있다. Space는 셸의 루프 정지라서 별개다',
  },
  volume: {
    value: 0.8,
    min: 0,
    max: 1,
    step: 0.05,
    label: '음량',
    hint: '스피커로 나가는 소리만 줄인다. 분석은 음량과 무관하게 그대로 들어간다',
  },

  fftSize: {
    // 드롭다운 값은 항상 문자열로 온다. 숫자로 선언해두면 처음 한 번만 숫자라 어긋난다
    value: '2048',
    options: [
      { value: '512', label: '512 (막대 256개)' },
      { value: '1024', label: '1024 (막대 512개)' },
      { value: '2048', label: '2048 (막대 1024개)' },
      { value: '4096', label: '4096 (막대 2048개)' },
      { value: '8192', label: '8192 (막대 4096개)' },
    ],
    label: 'FFT 크기',
    hint: '올리면 주파수를 잘게 나누지만 시간 분해능이 떨어져 반응이 굼떠진다. 2048이 무난하다',
  },
  smoothing: {
    value: 0.8,
    min: 0,
    max: 0.95,
    step: 0.01,
    label: '스무딩',
    hint: 'AnalyserNode가 직전 프레임과 섞는 비율. 0이면 파르르 떨고, 0.95면 반응이 느려진다',
  },
  barGain: {
    value: 1,
    min: 0.2,
    max: 4,
    step: 0.1,
    label: '막대 높이 배율',
    hint: '조용한 곡에서 막대가 바닥에 깔릴 때 올린다. 분석값 자체는 안 바뀐다',
  },
};
