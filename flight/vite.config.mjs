import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// News must load without the WebGL client, even on unsupported devices.
export default defineConfig({
  build: {
    rollupOptions: {
      input: ['index.html', 'news.html'].map((file) => fileURLToPath(new URL(file, import.meta.url))),
    },
  },
});
