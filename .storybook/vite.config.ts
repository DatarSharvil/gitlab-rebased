import vue from "@vitejs/plugin-vue";
import autoprefixer from "autoprefixer";
import tailwindcss from "tailwindcss";
import { defineConfig } from "vite";
import svgLoader from "vite-svg-loader";
export default defineConfig({
    plugins: [
        vue(),
        svgLoader({
            defaultImport: "component",
        }),
    ],
    css: {
        postcss: {
            plugins: [tailwindcss, autoprefixer],
        },
    },
    assetsInclude: ["**/*.svg"],
});
