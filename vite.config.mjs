import {defineConfig} from 'vite'

// Keep React and its scheduler cacheable when planner code changes.
export default defineConfig({
 build:{rollupOptions:{output:{manualChunks:{
  dialogue:['xstate','minisearch','zod/mini','./shared/day-story.ts'],
  react:['react','react-dom/client','scheduler'],
  interfaceWest:['pl','de','fr','it','es'].map(code=>'./src/locales/'+code+'.ts'),
  interfaceEast:['cs','lt','ro','bg','ru'].map(code=>'./src/locales/'+code+'.ts'),
  interfaceAsia:['hi','zh','ko','ja'].map(code=>'./src/locales/'+code+'.ts')
 }}}}
})
