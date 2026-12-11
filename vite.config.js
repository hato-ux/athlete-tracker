import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { importScripts: ['push-sw.js'], globPatterns: ['**/*.{js,css,html,woff2}'], globIgnores: ['**/assets/App-*.js'] }, // 旧アプリ（?legacy=1）は事前に落とさない
      manifest: {
        name: '野球コンディション管理',
        short_name: '選手管理',
        description: '野球選手のコンディション管理アプリ',
        theme_color: '#1c3a1c',
        background_color: '#f5f0e8',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      }
    })
  ]
})
