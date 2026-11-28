import worker from '../dist/server/index.js';

// Vercel 함수: 기존 Worker(fetch) 핸들러를 그대로 감싸서 실행합니다.
export default {
  async fetch(request) {
    return worker.fetch(request, process.env, { waitUntil: (p) => Promise.resolve(p).catch(() => {}) });
  },
};
