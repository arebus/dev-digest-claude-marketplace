import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base works for a project site (user.github.io/repo/) and a custom domain alike.
export default defineConfig({
  base: process.env.BASE_PATH ?? './',
  plugins: [react()],
  worker: { format: 'es' },
  build: { target: 'es2022' },
});
