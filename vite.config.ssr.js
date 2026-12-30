import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

import { contentIndexPlugin } from './scripts/vite-plugin-content-index.mjs'

function resolveBase() {
  const rawBase = String(process.env.VITE_BASE_PATH || '').trim()

  if (!rawBase || rawBase === '/') {
    return '/'
  }

  return rawBase.endsWith('/') ? rawBase : `${rawBase}/`
}

export default defineConfig({
  base: resolveBase(),
  plugins: [contentIndexPlugin(), vue()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
      '@blog': resolve(import.meta.dirname, 'blog'),
      '@site': resolve(import.meta.dirname, 'src/site'),
      '@framework': resolve(import.meta.dirname, 'src/framework')
    }
  },
  build: {
    ssr: resolve(import.meta.dirname, 'src/site/entry-server.js'),
    outDir: 'dist-ssr',
    emptyOutDir: true,
    copyPublicDir: false,
    rolldownOptions: {
      output: {
        entryFileNames: 'entry-server.js'
      }
    }
  }
})
