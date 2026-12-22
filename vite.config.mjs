import {defineConfig} from 'vite'

// Keep React and its scheduler cacheable when planner code changes.
export default defineConfig({
 build:{rollupOptions:{output:{manualChunks:{react:['react','react-dom/client','scheduler']}}}}
})
