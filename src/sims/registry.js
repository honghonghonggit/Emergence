import createDummy from './dummy.js';

/**
 * 셸이 아는 유일한 시뮬레이션 정보.
 *
 * create는 매 탭 진입마다 호출되므로 반드시 새 인스턴스를 반환해야 한다.
 * 무거운 초기화는 여기가 아니라 init()에서 한다.
 */
function dummyEntry(id, name, color) {
  return { id, name, create: () => createDummy({ name, color }) };
}

export const sims = [
  // 탭 전환과 정리를 눈으로 확인하려고 같은 더미를 색만 바꿔 둘 올려둔 것.
  // 실제 시뮬레이션이 들어오면 B는 뺀다.
  dummyEntry('dummy-a', '더미 A', '#6ea8ff'),
  dummyEntry('dummy-b', '더미 B', '#ffa657'),
];
