import { defineConfig } from 'vite';

// Оновлена Content-Security-Policy
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  // ДОДАНО 'unsafe-inline' — це необхідно для коректної роботи Leaflet (карти)
  "style-src 'self' 'unsafe-inline'", 
  "img-src 'self' data: https://server.arcgisonline.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co https://photon.komoot.io https://router.project-osrm.org",
  // ДОДАНО https://forms.gle — щоб дозволити відкриття вашої Google-форми
  "frame-src https://www.google.com https://docs.google.com https://forms.gle",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export default defineConfig({
  base: './',
  plugins: [{
    name: 'inject-csp',
    apply: 'build', // Працює тільки при збірці (npm run build)
    transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}">`),
  }],
});
