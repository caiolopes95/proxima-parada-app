import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const origin = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_ORIGIN;
    let url;
    try { url = new URL(origin); } catch { throw Error('Configure VITE_API_ORIGIN HTTPS explícito para o build.'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw Error('Configure VITE_API_ORIGIN como origem HTTPS sem credenciais para o build.');
    }
  }
  return {
  plugins: [react(), tailwindcss()],
  server: { host: 'localhost', port: 5173, strictPort: true },
  preview: { host: 'localhost', port: 5173, strictPort: true },
  };
});
