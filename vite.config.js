import { defineConfig } from 'vite';
import { resolve } from 'path';

const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://server.arcgisonline.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co https://photon.komoot.io https://router.project-osrm.org https://nominatim.openstreetmap.org",
  "frame-src https://www.google.com https://docs.google.com https://forms.gle",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export default defineConfig(({ command }) => ({
  // У prod — /FindMyRoute/ (шлях GitHub Pages). У dev — /.
  base: command === 'build' ? '/FindMyRoute/' : '/',
  plugins: [{
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}">`),
  }],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        scan: resolve(__dirname, 'scan/index.html'),
      },
    },
  },
}));
