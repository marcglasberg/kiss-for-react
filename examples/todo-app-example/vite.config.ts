import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    // Keep the app and Kiss on the same React instance.
    dedupe: ['react', 'react-dom'],
  },
})
