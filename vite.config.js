import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { WEB_DEMO_MODE, webDemoConfig } from './scripts/web-demo/vite-web-demo.mjs'

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  // 랜딩페이지 체험판 전용 빌드(`vite build --mode web-demo`). 앱 배포 빌드에는 영향이 없습니다.
  const demo = mode === WEB_DEMO_MODE ? webDemoConfig(command) : null
  return {
    // QA captures and native build outputs must not reload an active classroom session.
    server: { watch: { ignored: ['**/output/**', '**/src-tauri/**', '**/.local-fixtures/**', '**/landing/**'] } },
    plugins: [
      ...(demo ? demo.plugins : []),
      tailwindcss(),
      svelte()
    ],
    ...(demo ? { base: demo.base, publicDir: demo.publicDir, build: demo.build } : {}),
  }
})
