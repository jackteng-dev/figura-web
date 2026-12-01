import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:19092/figura'
  return {
    plugins: [vue({ template: { compilerOptions: { isCustomElement: tag => tag === 'model-viewer' } } })],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { host: '127.0.0.1', strictPort: true, proxy: { '/api': { target, changeOrigin: true } } },
    preview: { host: '127.0.0.1', strictPort: true, proxy: { '/api': { target, changeOrigin: true } } }
  }
})
