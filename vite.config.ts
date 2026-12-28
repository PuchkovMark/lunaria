import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'stories', test: /\/src\/stories\// }],
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      injectRegister: false,
      manifest: {
        name: 'Lunaria · Интерактивные истории',
        short_name: 'Lunaria',
        description: 'Коллекция романтических визуальных новелл',
        start_url: '/',
        scope: '/',
        id: '/',
        lang: 'ru',
        display: 'standalone',
        background_color: '#0c0c1c',
        theme_color: '#0c0c1c',
        icons: [192, 512].map((size) => ({
          src: '/icons/luna-' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png',
          purpose: 'any maskable',
        })),
      },
      workbox: {
        inlineWorkboxRuntime: true,
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,webmanifest,woff2,webp,svg,png,mp3,webm}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallbackDenylist: [/^\/api(?:\/|$)/, /[?&]vk_app_id=/],
      },
    }),
  ],
})
