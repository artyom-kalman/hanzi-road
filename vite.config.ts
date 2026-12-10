import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-supabase',
              test: /node_modules[\\/](@supabase|iceberg-js|tslib)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-hanzi',
              test: /node_modules[\\/]hanzi-writer[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
})
