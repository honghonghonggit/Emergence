/**
 * config 선언.
 *
 * index.js에서 분리했다. 선언만으로 200줄이 넘어서 같이 두면 로직이 안 보인다.
 * 값이 아니라 선언이므로, 이 객체는 패널이 읽기만 하고 시뮬레이션은 건드리지 않는다.
 */

export const settings = {
  renderer: {
    value: 'webgl',
    options: [
      { value: 'webgl', label: 'WebGL (점 스프라이트)' },
      { value: 'canvas2d', label: 'Canvas 2D (별마다 drawImage)' },
    ],
    label: '렌더러',
    hint: '같은 별 수로 바꿔보면 차이가 바로 보인다. WebGL을 못 만들면 자동으로 Canvas 2D가 된다',
  },
  armMode: {
    value: 'wave',
    options: [
      { value: 'wave', label: '밀도파 (궤도 모양에서 나옴)' },
      { value: 'material', label: '물질팔 (초기 배치로 만듦)' },
    ],
    label: '나선팔 방식',
    hint: '물질팔로 두고 1~2분 기다리면 안쪽이 빨라서 팔이 감겨 사라진다. 밀도파는 감기지 않는다',
  },
  starCount: {
    value: 40000, min: 500, max: 400000, step: 500,
    label: '별 수', hint: '많을수록 팔이 뚜렷해진다. Canvas 2D로 바꾸면 어디서 무너지는지 보인다',
  },
  diskRadius: {
    value: 1200, min: 300, max: 4000, step: 50,
    label: '원반 반지름', hint: '은하의 크기. 바꾸면 다시 만든다',
  },
  armCount: {
    value: 2, min: 1, max: 6, step: 1,
    label: '팔 수', hint: '궤도를 몇 겹 대칭으로 찌그러뜨릴지. 실제 나선은하는 대부분 2다',
  },
  armTwist: {
    value: 3.2, min: 0, max: 12, step: 0.1,
    label: '팔 감김',
    hint: '중심에서 가장자리까지 팔이 몇 라디안 도는지. 0이면 나선이 아니라 막대가 된다',
  },
  eccentricity: {
    value: 0.28, min: 0, max: 0.7, step: 0.01,
    label: '궤도 찌그러짐',
    hint: '팔의 선명도. 0이면 팔이 사라지고 매끈한 원반이 된다. 물질팔 방식에서는 안 쓴다',
  },
  armWidth: {
    value: 0.28, min: 0.02, max: 1.2, step: 0.02,
    label: '물질팔 굵기', hint: '물질팔 방식에서만 쓴다. 초기 배치가 나선에서 얼마나 흩어질지',
  },
  bulgeFraction: {
    value: 0.16, min: 0, max: 0.6, step: 0.01,
    label: '벌지 비율', hint: '중심 팽대부에 들어갈 별의 비율. 0이면 가운데가 빈다',
  },
  bulgeRadius: {
    value: 0.15, min: 0.03, max: 0.5, step: 0.01,
    label: '벌지 크기', hint: '원반 반지름에 대한 비율',
  },
  thickness: {
    value: 0.045, min: 0, max: 0.3, step: 0.005,
    label: '원반 두께',
    hint: '옆에서 봤을 때의 납작함. 0이면 완전한 평면이라 옆에서 선 하나로 보인다',
  },
  rotationSpeed: {
    value: 140, min: 0, max: 600, step: 5,
    label: '회전 속도',
    hint: '회전 곡선의 높이. 안쪽이 바깥보다 빨리 도는 차등 회전은 이 값과 무관하게 항상 있다',
  },
  timeScale: {
    value: 1, min: 0, max: 8, step: 0.1,
    label: '시간 배속', hint: '0이면 정지. 은하 회전과 행성 공전에 같이 걸린다',
  },

  systemRange: {
    value: 90, min: 20, max: 400, step: 5,
    label: '항성계 표시 거리',
    hint: '카메라가 이보다 가까워지면 항성계가 완전히 보인다. 그 3.5배부터 서서히 나타난다',
  },
  systemScale: {
    value: 12, min: 3, max: 40, step: 0.5,
    label: '항성계 크기', hint: '가장 바깥 행성 궤도의 반지름. 은하 반지름과 비교하면 10⁻²배다',
  },
  planetCount: {
    value: 6, min: 1, max: 10, step: 1,
    label: '행성 수 상한', hint: '항성마다 이 수 이하로 무작위. 같은 항성은 항상 같은 행성계가 나온다',
  },
  systemSpeed: {
    value: 1, min: 0, max: 4, step: 0.05,
    label: '행성 공전 속도',
    hint: '케플러 3법칙(T ∝ r^1.5)은 그대로다. 안쪽 행성이 바깥보다 빠른 건 이 값과 무관하다',
  },
  systemCount: {
    value: 8, min: 1, max: 24, step: 1,
    label: '동시 표시 항성계', hint: '카메라에서 가까운 순으로 이만큼만 펼친다',
  },
  orbitRings: {
    value: true, on: '궤도 선 표시',
    hint: '행성이 어디를 도는지 보여준다. 끄면 행성만 떠 있다',
  },
  followPath: {
    value: 0.35, min: 0, max: 1, step: 0.05,
    label: '추적 항성의 궤도',
    hint: '클릭한 항성이 은하를 도는 길. 0이면 안 그린다. 궤도는 공간에 정지해 있어서 시간이 지나도 선은 그대로다',
  },

  skyCount: {
    value: 1600, min: 0, max: 8000, step: 100,
    label: '배경 별 수',
    hint: '은하 밖 천구에 박힌 별. 0이면 은하 밖이 완전히 검다. 은하와 달리 돌지도 않고 다가가도 커지지 않는다',
  },
  skyBright: {
    value: 0.55, min: 0, max: 1.5, step: 0.05,
    label: '배경 별 밝기',
    hint: '올리면 은하와 섞여 보이기 시작한다. 배경답게 보이는 한계가 대략 0.8이다',
  },
  nebulaCount: {
    value: 140, min: 0, max: 600, step: 10,
    label: '성운 수',
    hint: '별과 같은 궤도식을 쓴다. 따로 팔에 배치하지 않아도 저절로 팔을 따라 늘어선다',
  },
  nebulaSize: {
    value: 60, min: 10, max: 260, step: 5,
    label: '성운 크기', hint: '올리면 뭉게뭉게 커지고 은하가 뿌예진다',
  },
  bloom: {
    value: 0.45, min: 0, max: 1.5, step: 0.05,
    label: '블룸',
    hint: '밝은 곳이 번지는 정도. 0이면 그 패스를 아예 건너뛴다. Canvas 2D 렌더러에서는 안 걸린다',
  },
  fov: {
    value: 62, min: 25, max: 110, step: 1,
    label: '시야각', hint: '올리면 광각이 되어 원근이 과장되고, 내리면 망원처럼 납작해진다',
  },
  starSize: {
    value: 1, min: 0.2, max: 5, step: 0.1,
    label: '별 크기', hint: '점 스프라이트의 배율. 올리면 예쁘지만 채우기 비용이 제곱으로 는다',
  },
  exposure: {
    value: 1, min: 0.1, max: 3, step: 0.05,
    label: '노출', hint: '전체 밝기. 올리면 중심부터 흰색으로 타고, 내리면 어두운 별부터 사라진다',
  },
  depthFade: {
    value: 0.5, min: 0, max: 3, step: 0.05,
    label: '거리 감쇠', hint: '먼 별을 얼마나 어둡게 할지. 0이면 깊이가 잘 안 읽힌다',
  },
  spin: {
    value: 0.03, min: 0, max: 0.8, step: 0.01,
    label: '카메라 자동 회전', hint: '은하의 회전이 아니라 보는 각도가 도는 속도(rad/s)',
  },
  zoomIn: { action: '＋  확대' },
  zoomOut: {
    action: '－  축소',
    hint: '휠과 같다. 휠은 커서가 가리키는 곳으로 다가가고, 버튼은 보고 있는 곳으로 다가간다',
  },
  release: {
    action: '추적 해제',
    hint: '항성을 클릭하면 카메라가 그 항성을 따라간다. 우클릭이나 Esc로도 풀린다',
  },
  showHud: {
    value: true, on: '축척·항성 정보 표시',
    hint: '왼쪽 아래 축척 막대와, 추적 중일 때 오른쪽 위 항성 제원',
  },
  showStats: {
    value: true, on: '성능 수치 표시',
    hint: 'fps는 20에서 멈춘다. 셸이 dt를 1/20초로 자르기 때문이고, 20이 뜨면 그보다 느린 것이다',
  },
};
