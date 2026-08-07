import createNbody from './nbody/index.js';
import createGalaxy from './galaxy/index.js';
import createAudio from './audio/index.js';
import createSand from './sand/index.js';
import createReaction from './reaction/index.js';

/**
 * 셸이 아는 유일한 시뮬레이션 정보.
 *
 * create는 매 탭 진입마다 호출되므로 반드시 새 인스턴스를 반환해야 한다.
 * 무거운 초기화는 여기가 아니라 init()에서 한다.
 * id는 localStorage에 저장되는 키라서, 바꾸면 마지막 탭 기억이 깨진다.
 */
export const sims = [
  { id: 'nbody', name: 'N-body 중력', create: createNbody },
  { id: 'galaxy', name: '은하', create: createGalaxy },
  { id: 'audio', name: '오디오 비주얼라이저', create: createAudio },
  { id: 'sand', name: '폴링 샌드', create: createSand },
  { id: 'reaction', name: '반응확산', create: createReaction },
];
