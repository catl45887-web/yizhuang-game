import {defineConfig, type Plugin} from 'vite';
import {createReadStream, statSync, cpSync, existsSync} from 'node:fs';
import {resolve, extname, join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// 现有 assets/ 原样沿用：不移动、不改写。开发期按 /assets/* _serve_，构建期整目录拷入 dist/assets。
const MIME: Record<string, string> = {
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2', '.css': 'text/css',
};

function assetsPlugin(): Plugin {
  const root = resolve(__dirname, 'assets');
  return {
    name: 'yizhuang-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        if (!url.startsWith('/assets/')) return next();
        const file = join(root, decodeURIComponent(url.slice('/assets/'.length)));
        if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404; res.end('not found'); return;
        }
        res.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        // 必须给出 Content-Length / Accept-Ranges：否则浏览器把音视频当直播流，
        // duration 变成 Infinity，字幕音画同步与视频进度条都会失效。
        const size = statSync(file).size;
        res.setHeader('Accept-Ranges', 'bytes');
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
        if (range && (range[1] || range[2])) {
          let start = range[1] ? parseInt(range[1], 10) : size - parseInt(range[2], 10);
          let end = range[1] && range[2] ? parseInt(range[2], 10) : size - 1;
          start = Math.max(0, start); end = Math.min(size - 1, end);
          if (start > end) {
            res.statusCode = 416;
            res.setHeader('Content-Range', `bytes */${size}`);
            res.end(); return;
          }
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
          res.setHeader('Content-Length', String(end - start + 1));
          createReadStream(file, {start, end}).pipe(res);
          return;
        }
        res.setHeader('Content-Length', String(size));
        createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      const out = resolve(__dirname, 'dist/assets');
      if (existsSync(resolve(__dirname, 'dist'))) cpSync(root, out, {recursive: true});
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [assetsPlugin()],
  server: {port: 5173, host: true},
  preview: {port: 4173, host: true},
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {three: ['three']},
      },
    },
  },
});