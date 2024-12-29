import tailwind from "@astrojs/tailwind";
import vue from "@astrojs/vue";
import { defineConfig } from "astro/config";
import svgLoader from "vite-svg-loader";
// https://astro.build/config
export default defineConfig({
	outDir: "public",
	publicDir: "src/public",
	integrations: [tailwind(), vue({
    
  })],
  vite: {
    assetsInclude: [ '**/*.svg'],
    plugins: [
      svgLoader()
    ],
    build: {
      emptyOutDir: true
    }
    
  }


});
