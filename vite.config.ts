import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Jalur relatif, supaya bisa dibuka dari sub-alamat GitHub Pages.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { globPatterns: ['**/*.{js,css,html,png,woff2}'] },
      manifest: {
        name: 'StockHome',
        short_name: 'StockHome',
        description: 'Catatan belanja bulanan, kendaraan, dan barang rumah.',
        lang: 'id',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#f2f7f4',
        theme_color: '#f2f7f4',
        icons: [
          { src: 'ikon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'ikon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'ikon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
