import './style.css';

const tabbar = document.getElementById('tabbar');
const panel = document.getElementById('panel');

// 1단계: 레이아웃 확인용 자리표시자. 2단계에서 tabs.js / panel.js가 대체한다.
tabbar.innerHTML = `
  <button class="tab" aria-selected="true">더미</button>
  <button class="tab" aria-selected="false">(예정) N-body 중력</button>
`;

panel.innerHTML = `
  <h2 class="panel-title">컨트롤</h2>
  <p class="panel-empty">3단계에서 슬라이더가 여기에 자동 생성됩니다.</p>
`;
