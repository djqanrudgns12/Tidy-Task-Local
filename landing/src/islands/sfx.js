// 자체 제작 효과음(CC0/자체 합성 MP3) 경량 재생기.
// 사용자 명시 클릭/토글 시에만 재생하며, 오디오 미지원·자동재생 차단 환경에서는 조용히 무시합니다.

const cache = new Map();
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '') + '/';

export function playSfx(name, enabled = true, volume = 0.42) {
  if (!enabled || typeof Audio !== 'function') return;
  try {
    let audio = cache.get(name);
    if (!audio) {
      audio = new Audio(`${BASE}sfx/${name}.mp3`);
      audio.preload = 'none';
      cache.set(name, audio);
    }
    const clone = audio.cloneNode();
    clone.volume = volume;
    clone.play().catch(() => {});
  } catch {
    // 오디오 재생 불가 환경 무시
  }
}
