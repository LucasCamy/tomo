import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { version as release } from './package.json';

function offlineShell(): Plugin {
  return {
    name: 'tomo-offline-shell',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      if (!dir) throw new Error('Diretório do build web ausente');
      const template = readFileSync(resolve(__dirname, 'scripts/web-worker.js'), 'utf8');
      const indexPath = resolve(dir, 'index.html');
      const html = readFileSync(indexPath, 'utf8');
      const files = [
        'manifest.webmanifest',
        'icons/icon-32.png',
        'icons/icon-180.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/maskable-512.png',
        ...Object.keys(bundle).filter(name => /^assets\/.+\.(js|css|woff2|png)$/.test(name)),
      ].sort();
      const integrity = Object.fromEntries(files.map(name => {
        const hash = createHash('sha256').update(readFileSync(resolve(dir, name))).digest('base64');
        return ['/' + name, 'sha256-' + hash];
      }));
      const version = createHash('sha256').update(release).update(template).update(html)
        .update(JSON.stringify(integrity)).digest('hex').slice(0, 24);
      // O proxy pode acrescentar scripts ao HTML. A marca identifica o build mesmo nesse caso.
      const marker = `<meta name="tomo-build" content="${version}" />`;
      writeFileSync(indexPath, html.replace('</head>', `  ${marker}\n  </head>`));
      const config = JSON.stringify({ version, integrity, release });
      writeFileSync(resolve(dir, 'sw.js'), `const { version, integrity, release } = ${config};\n${template}`);
    },
  };
}

export default defineConfig(({ mode, command, isPreview }) => mode === 'web' || (command === 'serve' && !isPreview) ? {
  base: './',
  plugins: [react(), offlineShell()],
  publicDir: 'web-public',
  build: { outDir: 'dist-web', rollupOptions: { input: ['index.html', 'sobre.html', 'privacidade.html', 'social.html'] } },
} : {
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    modulePreload: {
      polyfill: false,
    },
    rollupOptions: {
      input: {
        dashboard: resolve(__dirname, 'dashboard.html'),
        popup: resolve(__dirname, 'popup.html'),
        background: resolve(__dirname, 'src/background.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) =>
          chunkInfo.name === 'background'
            ? 'background.js'
            : 'assets/[name]-[hash].js',
      },
    },
  },
});
