import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// GitHub Pages віддає сайт з /bezmin/ — той самий origin, що й у Комори та Печі (спільний вхід Google)
const base = process.env.BASE_PATH ?? '/bezmin/';

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    preact(),
    VitePWA({
      // PK-04: нова версія не перезавантажує сторінку сама — лише плашка «Є нова версія. Оновити» (src/update.js).
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Безмін',
        short_name: 'Безмін',
        description: 'Вага, тренд і добова ціль',
        lang: 'uk',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#E9F1EC',
        theme_color: '#E4EFEA',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,webp,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 3000000,
      },
    }),
  ],
  build: { target: 'es2020', minify: true, cssMinify: true },
  test: { environment: 'node' },
});
