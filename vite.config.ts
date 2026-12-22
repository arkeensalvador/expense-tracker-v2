import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/dexie') || id.includes('node_modules/zod/'))
            return 'storage'
          if (id.includes('node_modules/react-dom/')) return 'react'
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      manifest: {
        name: 'Saldo • Personal Expense Tracker',
        short_name: 'Saldo',
        start_url: '/',
        display: 'standalone',
        theme_color: '#04665c',
        background_color: '#f5f7fa',
        icons: [192, 512].map((size) => ({
          src: `/logo/icon-${size}.png`,
          sizes: `${size}x${size}`,
          type: 'image/png',
        })),
      },
      injectManifest: {
        globPatterns: ['index.html', '**/*.{js,css,woff2,svg,png,ico}'],
        globIgnores: ['logo/saldo.svg', 'logo/saldo-logo*.png'],
      },
    }),
  ],
})
