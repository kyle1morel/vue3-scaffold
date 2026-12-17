/// <reference types="vitest" />
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import vueJsx from '@vitejs/plugin-vue-jsx';
import vueDevTools from 'vite-plugin-vue-devtools';

import pkg from './package.json' with { type: 'json' };

const proxyObject = {
  target: 'http://localhost:8080',
  ws: true,
  changeOrigin: true
};

// https://vitejs.dev/config/
export default defineConfig({
  // base: './',
  define: {
    'import.meta.env.APP_VERSION': JSON.stringify(pkg.version)
  },
  plugins: [
    tailwindcss(),
    vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('sdg-') } } }),
    vueDevTools(),
    vueJsx()
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    proxy: {
      '/api': proxyObject,
      '/config': proxyObject
    }
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    include: ['**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx,vue}'],
    exclude: [...configDefaults.exclude, 'packages/template/*'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'clover', 'lcov']
    }
  }
});
