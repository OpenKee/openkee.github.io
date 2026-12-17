import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages 用户站点部署在根路径。
export default defineConfig({
  base: '/',
  plugins: [vue()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
})








