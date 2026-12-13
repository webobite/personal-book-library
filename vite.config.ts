import { createHash } from 'node:crypto';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Hosts the app talks to. A request to any other host is blocked by the Content Security Policy,
 * so add a host here when a feature starts calling a new service.
 */
const CONNECT_HOSTS = ['https://overpass-api.de', 'https://overpass.private.coffee'];

function originOf(url: string | undefined): string | null {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

/**
 * Adds a Content Security Policy to the built page. GitHub Pages can't send headers, so it goes in a
 * <meta> tag. Scripts may only come from this site (plus the inline theme script, allowed by its hash),
 * and the page may only call this site, the configured Supabase project and the hosts above.
 */
function contentSecurityPolicy(supabaseUrl: string | undefined): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          (m) => `'sha256-${createHash('sha256').update(m[1] ?? '').digest('base64')}'`,
        );
        const supabase = originOf(supabaseUrl);
        // wss: for Supabase Realtime, which keeps library discussions live.
        const connect = ["'self'", ...CONNECT_HOSTS, ...(supabase ? [supabase, supabase.replace(/^http/, 'ws')] : [])];
        const policy = [
          "default-src 'self'",
          `script-src 'self' ${hashes.join(' ')}`,
          // Radix, Sonner and Leaflet set inline styles at runtime.
          "style-src 'self' 'unsafe-inline'",
          // Book covers can be any https image; local covers are blob: or data: URLs.
          "img-src 'self' https: data: blob:",
          "font-src 'self' data:",
          `connect-src ${connect.join(' ')}`,
          "worker-src 'self' blob:",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join('; ');
        return html.replace(/(<meta charset="UTF-8" \/>)/i, `$1\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
      },
    },
  };
}

// `base: './'` keeps the built site working from any sub-path (e.g. GitHub Pages
// project sites) because routing is hash-based.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss(), contentSecurityPolicy(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL)],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    rolldownOptions: {
      output: {
        // Long-lived libraries get their own files so browsers can keep them cached between app updates.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/ },
            { name: 'dexie', test: /node_modules[\\/](dexie|dexie-react-hooks)[\\/]/ },
          ],
        },
      },
    },
  },
}));
