import { defineConfig } from 'vite';

// Жорстка Content-Security-Policy додається тільки у production-збірку
// (у dev її блокує HMR). Ніяких inline-скриптів і сторонніх CDN.
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: https://server.arcgisonline.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co https://photon.komoot.io https://router.project-osrm.org",
  "frame-src https://www.google.com https://docs.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export default defineConfig({
  base: './', // працює і на github.io/<repo>/, і на кастомному домені
  plugins: [{
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}">`),
  }],
});
