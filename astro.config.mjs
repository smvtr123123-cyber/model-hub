import { defineConfig } from 'astro/config';

// Netlify 주소가 정해지면 site 값을 바꿔 주세요 (OG 태그, sitemap 등에 사용).
export default defineConfig({
  // 이 주소가 Ollama 허용 안내문(OLLAMA_ORIGINS)에 그대로 나온다. 실제로 열리는 주소여야 방문자의 대화가 동작한다.
  site: 'https://model-dock.netlify.app',
});
