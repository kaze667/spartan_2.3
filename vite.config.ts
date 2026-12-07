import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Chemins relatifs : la même compilation fonctionne à la racine d'un
  // domaine comme dans un sous-dossier (GitHub Pages : pseudo.github.io/depot/).
  base: './',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 600,
  },
});
