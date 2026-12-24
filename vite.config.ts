import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Caminhos relativos: o mesmo build serve em usuario.github.io/repo/ e na raiz de um domínio.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Convés: coleção de cartas', short_name: 'Convés', lang: 'pt-BR', start_url: './', scope: './', display: 'standalone',
        description: 'Controle da sua coleção de cartas, no seu aparelho.', background_color: '#E4EFF2', theme_color: '#E4EFF2',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        // O catálogo não passa por aqui: src/data/sync.ts o guarda no IndexedDB.
        runtimeCaching: [{
          urlPattern: ({ url }) => url.hostname === 'tcgplayer-cdn.tcgplayer.com',
          handler: 'CacheFirst',
          options: { cacheName: 'imagens-cartas', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 4000, maxAgeSeconds: 180 * 86400, purgeOnQuotaError: true } },
        }],
      },
    }),
  ],
  test: { environment: 'node' },
});
