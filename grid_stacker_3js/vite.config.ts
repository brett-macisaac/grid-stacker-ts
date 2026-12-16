import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,webmanifest,svg,png,woff,woff2,mp3,wav}'],
      },
      manifest: {
        name: 'Grid Stacker',
        short_name: 'Grid Stacker',
        display: 'standalone',
        theme_color: '#071526',
        background_color: '#071526',
        icons: [192, 512].map((size) => ({
          src: 'icon' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png',
        })),
      },
    }),
  ],
})
