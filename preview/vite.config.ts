import { defineConfig } from 'vite'; import react from '@vitejs/plugin-react'; import { fileURLToPath } from 'node:url';
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({ root: at('..'), publicDir: false, plugins: [react()], resolve: { alias: [{ find: '@supabase/supabase-js', replacement: at('./mock.ts') }, { find: 'react-router-dom', replacement: at('./router.tsx') }] },
  define: { 'import.meta.env.VITE_SUPABASE_URL': '"https://preview.invalid"', 'import.meta.env.VITE_SUPABASE_KEY': '"x"' }, build: { outDir: '/tmp/pvdist', emptyOutDir: true, assetsInlineLimit: 1e8, cssCodeSplit: false, chunkSizeWarningLimit: 9000 } });
