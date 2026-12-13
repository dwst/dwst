/*

  Authors: Toni Ruottu, Finland 2010-2026

  This file is part of Dark WebSocket Terminal.

  CC0 1.0 Universal, http://creativecommons.org/publicdomain/zero/1.0/

  To the extent possible under law, Dark WebSocket Terminal developers have waived all
  copyright and related or neighboring rights to Dark WebSocket Terminal.

*/

// Vite compiles only the app's JavaScript and CSS. The dwstLayout plugin
// lays out the rest of build/<version>/ the way dwst.github.io expects:
// fixed, unhashed file names, the hand-written dwst.html with its <base>
// rewritten, a self-contained service worker, and the root symlinks.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build, defineConfig } from 'vite';
import {
  buildStyleguide,
  contentSecurityPolicy,
  devContentSecurityPolicy,
} from './tools/styleguide.mjs';

const VERSION = (() => {
  const stdout = execFileSync('git', ['describe', '--tags'], {
    encoding: 'ascii',
  });
  const [firstLine] = stdout.split('\n')[0].split('\r');
  const prefix = 'v';
  if (firstLine.startsWith(prefix)) {
    return firstLine.slice(prefix.length);
  }
  throw new Error('Unexpected version number format');
})();

const sourceBase = path.resolve(import.meta.dirname, 'dwst');
const buildBase = path.resolve(import.meta.dirname, 'build');
const versionBase = path.join(buildBase, VERSION);
const stylesBase = path.join(sourceBase, 'styles');
const define = { VERSION: JSON.stringify(VERSION) };

const rootLinks = [
  { link: 'index.html', target: 'dwst.html' },
  {
    link: 'service_worker.js',
    target: path.join('scripts', 'service_worker.js'),
  },
  {
    link: path.join('styleguide', 'index.html'),
    target: path.join('styleguide', 'index.html'),
  },
];

// Every emitted asset keeps the path it has under dwst/; the CSS entry
// becomes styles/dwst.css. The service worker's staticAssets list and the
// preload links in dwst.html rely on these names.
function assetFileName(info) {
  const [original] = info.originalFileNames;
  if (typeof original !== 'string') {
    throw new Error(`Asset without a source file: ${info.names.join(', ')}`);
  }
  if (original.endsWith('.css')) {
    return 'styles/dwst.css';
  }
  return original;
}

// The service worker runs from /service_worker.js, so it must be one
// classic script with no imports. It gets a build of its own because a
// shared build would split the config module both entries import.
function buildServiceWorker() {
  return build({
    configFile: false,
    root: sourceBase,
    logLevel: 'warn',
    define,
    build: {
      outDir: versionBase,
      emptyOutDir: false,
      sourcemap: true,
      rolldownOptions: {
        input: path.join(sourceBase, 'scripts', 'service_worker.js'),
        output: {
          format: 'iife',
          entryFileNames: 'scripts/service_worker.js',
        },
      },
    },
  });
}

function emitSourceFile(context, fileName, source) {
  context.emitFile({ type: 'asset', fileName, source });
}

function dwstLayout() {
  return {
    name: 'dwst-layout',
    apply: 'build',
    config() {
      // Builds only: without VERSION the dev server behaves like the
      // unbuilt source, including not registering the service worker.
      return { define };
    },
    buildStart() {
      // Start from an empty build/, as tools/release.mjs overlays every
      // version directory it finds there.
      fs.rmSync(buildBase, { recursive: true, force: true });
    },
    generateBundle() {
      const html = fs
        .readFileSync(path.join(sourceBase, 'dwst.html'), 'utf8')
        .replace('<base href="/"', `<base href="/${VERSION}/"`);
      emitSourceFile(this, 'dwst.html', html);
      const images = fs
        .readdirSync(path.join(sourceBase, 'images'))
        .map((name) => path.join('images', name));
      for (const fileName of ['manifest.json', ...images]) {
        emitSourceFile(
          this,
          fileName,
          fs.readFileSync(path.join(sourceBase, fileName)),
        );
      }
      emitSourceFile(
        this,
        'styleguide/favicon.ico',
        fs.readFileSync(path.join(stylesBase, 'favicon.ico')),
      );
      emitSourceFile(
        this,
        'styleguide/index.html',
        buildStyleguide(stylesBase, `/${VERSION}/`, contentSecurityPolicy),
      );
    },
    async closeBundle() {
      await buildServiceWorker();
      for (const rootLink of rootLinks) {
        const linkPath = path.join(buildBase, rootLink.link);
        const target = path.join(versionBase, rootLink.target);
        fs.mkdirSync(path.dirname(linkPath), { recursive: true });
        fs.rmSync(linkPath, { force: true });
        fs.symlinkSync(path.relative(path.dirname(linkPath), target), linkPath);
      }
    },
  };
}

// The dev server serves dwst/ unbuilt; open the app at / as well as at
// /dwst.html.
function dwstDevIndex() {
  return {
    name: 'dwst-dev-index',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/') {
          req.url = '/dwst.html';
        }
        next();
      });
    },
  };
}

// The dev server renders the style guide from the current sources at
// /styleguide/ and reloads it whenever a stylesheet or overview.md changes.
function dwstDevStyleguide() {
  return {
    name: 'dwst-dev-styleguide',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/styleguide') {
          res.writeHead(301, { Location: '/styleguide/' });
          res.end();
          return;
        }
        if (req.url === '/styleguide/favicon.ico') {
          res.setHeader('Content-Type', 'image/x-icon');
          res.end(fs.readFileSync(path.join(stylesBase, 'favicon.ico')));
          return;
        }
        if (
          req.url !== '/styleguide/' &&
          req.url !== '/styleguide/index.html'
        ) {
          next();
          return;
        }
        const html = buildStyleguide(stylesBase, '/', devContentSecurityPolicy);
        server
          .transformIndexHtml(req.url, html)
          .then((transformed) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(transformed);
          })
          .catch(next);
      });
      const reload = (file) => {
        if (path.dirname(file) === stylesBase) {
          server.ws.send({ type: 'full-reload' });
        }
      };
      server.watcher.on('change', reload);
      server.watcher.on('add', reload);
      server.watcher.on('unlink', reload);
    },
  };
}

export default defineConfig({
  root: sourceBase,
  base: './',
  plugins: [dwstLayout(), dwstDevIndex(), dwstDevStyleguide()],
  build: {
    outDir: versionBase,
    emptyOutDir: false,
    sourcemap: true,
    assetsInlineLimit: 0,
    cssMinify: false,
    modulePreload: false,
    rolldownOptions: {
      input: {
        dwst: path.join(sourceBase, 'scripts', 'dwst.js'),
        styles: path.join(sourceBase, 'styles', 'dwst.css'),
      },
      output: {
        entryFileNames: 'scripts/[name].js',
        assetFileNames: assetFileName,
      },
    },
  },
});
