import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(
  fs.readFileSync(path.resolve(import.meta.dirname, './package.json'), 'utf8')
) as { version?: string };

const appVersion = pkg.version || '1.0.0';
const buildId = process.env.VITE_BUILD_ID?.trim() || `${appVersion}-${Date.now()}`;

function emitVersionManifestPlugin() {
  return {
    name: 'emit-version-manifest',
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, './dist');
      if (!fs.existsSync(distDir)) return;
      const manifest = {
        version: appVersion,
        buildId,
        publishedAt: new Date().toISOString(),
        bundlePath: '/ota/bundle.zip',
        releaseNotes: 'Latest LUDO ARENA web improvements, balance updates, and mobile refinements.',
      };
      fs.writeFileSync(path.join(distDir, 'version.json'), JSON.stringify(manifest, null, 2));
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_ID__: JSON.stringify(buildId),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: [
        'icons/icon.svg',
        'icons/favicon-64.png',
        'icons/logo-crest.png',
        'icons/logo-full.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-maskable-512.png',
      ],
      manifest: {
        name: 'LUDO ARENA',
        short_name: 'LUDO ARENA',
        description:
          'Real-time multiplayer Ludo gaming platform powered by Firebase with private rooms, matchmaking, tournaments, and AI bots.',
        theme_color: '#0C0628',
        background_color: '#0C0628',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/version\.json$/, /^\/ota\//],
      },
    }),
    emitVersionManifestPlugin(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (
            id.includes('node_modules/react') ||
            id.includes('node_modules/react-dom') ||
            id.includes('node_modules/react-router')
          ) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/framer-motion') || id.includes('node_modules/lucide-react')) {
            return 'vendor-ui';
          }
          if (id.includes('node_modules/@firebase/firestore') || id.includes('node_modules/firebase/firestore')) {
            return 'vendor-firebase-firestore';
          }
          if (id.includes('node_modules/@firebase/auth') || id.includes('node_modules/firebase/auth')) {
            return 'vendor-firebase-auth';
          }
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'vendor-firebase-core';
          }
          return undefined;
        },
      },
    },
  },
});
