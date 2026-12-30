import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
      '@blog': resolve(import.meta.dirname, 'blog'),
      '@site': resolve(import.meta.dirname, 'src/site'),
      '@framework': resolve(import.meta.dirname, 'src/framework')
    }
  },
  plugins: [vue()],
  build: {
    outDir: 'dist-lib',
    copyPublicDir: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/framework/index.js'),
      name: 'VueBlogFramework',
      fileName: (format) => (format === 'umd' ? 'vue-blog-framework.umd.cjs' : 'vue-blog-framework.es.js'),
      cssFileName: 'style'
    },
    rolldownOptions: {
      // 排除不打包的依赖
      external: ['vue', 'vue-router', 'pinia'],
      output: {
        exports: 'named',
        // 为外部依赖提供全局变量
        globals: {
          vue: 'Vue',
          'vue-router': 'VueRouter',
          pinia: 'Pinia'
        }
      }
    }
  }
})
