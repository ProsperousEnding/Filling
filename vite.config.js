import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'
import { adminImagesPlugin } from './scripts/admin-images.mjs'
import { localAdminPlugin } from './scripts/vite-plugin-local-admin.mjs'
import { contentIndexPlugin } from './scripts/vite-plugin-content-index.mjs'

// Starter keeps the runtime in a cache and mounts the site's content into it.
const siteRoot = process.env.FILLING_SITE_ROOT

function resolveBase() {
  const rawBase = String(process.env.VITE_BASE_PATH || '').trim()

  if (!rawBase || rawBase === '/') {
    return '/'
  }

  return rawBase.endsWith('/') ? rawBase : `${rawBase}/`
}

export default defineConfig({
  base: resolveBase(),
  build: {
    minify: 'terser',
    terserOptions: { compress: { passes: 2 } },
    manifest: true,
    ssrManifest: true
  },
  plugins: [contentIndexPlugin(), adminImagesPlugin(), localAdminPlugin({ siteRoot }), vue()],
  server: {
    host: '127.0.0.1',
    fs: siteRoot ? { allow: [__dirname, resolve(siteRoot, 'blog/content'), resolve(siteRoot, 'public')] } : {}
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@blog': resolve(__dirname, 'blog'),
      '@site': resolve(__dirname, 'src/site'),
      '@framework': resolve(__dirname, 'src/framework')
    }
  }
})
