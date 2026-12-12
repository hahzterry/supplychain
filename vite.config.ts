import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  const isProduction = mode === 'production';

  const apiTarget =
    env.API_PROXY_TARGET ||
    'http://localhost:8001';

  const copilotTarget =
    env.COPILOT_PROXY_TARGET ||
    'http://localhost:4001';

  return {
    plugins: [react()],

    base: '/',

    appType: 'spa',

    define: {
      __APP_NAME__: JSON.stringify(
        'VIDWMS Dock Intelligence'
      ),

      __APP_VERSION__: JSON.stringify('1.0.0'),

      __APP_DOMAIN__: JSON.stringify(
        'dock.vidwms.com'
      ),

      __APP_ENV__: JSON.stringify(mode),
    },

    server: {
      host: '0.0.0.0',

      port: 5174,

      strictPort: true,

      cors: false,

      proxy: {
        '/api/copilotkit': {
          target: copilotTarget,

          changeOrigin: true,

          secure: copilotTarget.startsWith('https:'),

          ws: true,

          timeout: 120000,

          proxyTimeout: 120000,
        },

        '/api': {
          target: apiTarget,

          changeOrigin: true,

          secure: apiTarget.startsWith('https:'),

          ws: true,

          timeout: 60000,

          proxyTimeout: 60000,
        },
      },
    },

    preview: {
      host: '0.0.0.0',

      port: 4173,

      strictPort: true,
    },

    build: {
      outDir: 'dist',

      assetsDir: 'assets',

      emptyOutDir: true,

      sourcemap: !isProduction,

      minify: 'esbuild',

      target: 'es2022',

      cssCodeSplit: true,

      chunkSizeWarningLimit: 1500,
    },

    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'recharts',
        '@fluentui/react-components',
        'jspdf',
        'pptxgenjs',
        'file-saver',
      ],
    },

    resolve: {
      dedupe: [
        'react',
        'react-dom',
      ],
    },

    esbuild: {
      legalComments: 'none',
    },
  };
});
