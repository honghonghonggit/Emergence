import { defineConfig } from 'vite';

export default defineConfig({
  // 상대 경로로 빌드해야 정적 호스팅 하위 경로에서도 그대로 열린다
  base: './',
  server: { open: false },
});
