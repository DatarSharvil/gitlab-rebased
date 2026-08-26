import fs, { copyFile } from "node:fs/promises";
import vue from "@astrojs/vue";
import { Resvg } from "@resvg/resvg-js";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import relativeLinks from "astro-relative-links";
import satori from "satori";
import sharp from "sharp";
import svgLoader from "vite-svg-loader";

const buildAssetsDir = "tmp/assets";
const publicDir = "public";

// https://astro.build/config
export default defineConfig({
    // Static output mode - no SSR, purely client-side rendered
    output: "static",
    outDir: publicDir,
    publicDir: buildAssetsDir,
    integrations: [
        vue({}),
        {
            name: "og-images",
            hooks: {
                "astro:build:done": async () => {
                    const year = process.env.PUBLIC_GITLAB_YEAR;
                    const username = process.env.PUBLIC_GITLAB_USERNAME;

                    if (!year || !username) {
                        throw new Error("Year or username is not set");
                    }

                    // Fetch Roboto font from Google Fonts
                    const fontResponse = await fetch(
                        "https://fonts.googleapis.com/css2?family=Roboto:wght@900&display=swap",
                    );
                    const fontCSS = await fontResponse.text();
                    const fontUrl = fontCSS.match(/src: url\((.+)\) format\('(woff2|truetype)'\)/)?.[1];

                    if (!fontUrl) {
                        throw new Error("Could not find font URL in CSS");
                    }

                    const fontData = await fetch(fontUrl).then((res) => res.arrayBuffer());

                    const svg = await satori(
                        {
                            type: "div",
                            key: "og-image",
                            props: {
                                style: {
                                    height: "100%",
                                    width: "100%",
                                    display: "flex",
                                    flexDirection: "column",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    backgroundColor: "#ffffff",
                                    fontWeight: 900,
                                    backgroundImage:
                                        "linear-gradient(45deg, rgba(102, 102, 196, 0.1) 0%, rgba(252, 109, 38, 0.1) 100%)",
                                },
                                children: [
                                    {
                                        type: "div",
                                        key: "gitlab-title",
                                        props: {
                                            style: {
                                                fontSize: "80px",
                                                background: "linear-gradient(45deg, #6666c4 0%, #fc6d26 100%)",
                                                backgroundClip: "text",
                                                "-webkit-background-clip": "text",
                                                color: "transparent",
                                            },
                                            children: "GitLab",
                                        },
                                    },
                                    {
                                        type: "div",
                                        key: "wrapped-title",
                                        props: {
                                            style: {
                                                fontSize: "120px",
                                                background: "linear-gradient(45deg, #6666c4 0%, #fc6d26 100%)",
                                                backgroundClip: "text",
                                                "-webkit-background-clip": "text",
                                                color: "transparent",
                                                display: "flex",
                                                gap: "20px",
                                                alignItems: "center",
                                            },
                                            children: ["Wrapped ", year],
                                        },
                                    },
                                    {
                                        type: "div",
                                        key: "username",
                                        props: {
                                            style: {
                                                fontSize: "40px",
                                                marginTop: "20px",
                                                opacity: 0.8,
                                                color: "#666666",
                                            },
                                            children: `@${username}`,
                                        },
                                    },
                                ],
                            },
                        },
                        {
                            width: 1200,
                            height: 630,
                            fonts: [
                                {
                                    name: "Roboto",
                                    data: fontData,
                                    weight: 900,
                                    style: "normal",
                                },
                            ],
                        },
                    );

                    const resvg = new Resvg(svg);
                    const pngData = resvg.render();
                    const pngBuffer = pngData.asPng();

                    try {
                        await createDirectories();
                        await Promise.all([handleOGImage(username, year, pngBuffer), handleFavicons()]);
                    } catch (e) {
                        console.log("Assets generation failed", e);
                    }
                },
            },
        },
        relativeLinks(),
    ],
    vite: {
        assetsInclude: ["**/*.svg"],
        // @ts-expect-error - Vite version mismatch between tailwindcss and astro
        plugins: [svgLoader(), tailwindcss()],
        build: {
            emptyOutDir: true,
            // Performance optimizations
            target: "esnext", // Modern browsers only - smaller bundles
            cssCodeSplit: true, // Split CSS per page
            sourcemap: false, // Disable sourcemaps in production
            minify: "esbuild", // Fast minification
            rollupOptions: {
                output: {
                    // Manual chunk splitting for better caching
                    manualChunks: {
                        // Vendor chunks - cached separately
                        "vendor-vue": ["vue", "pinia"],
                        "vendor-charts": ["echarts", "vue-echarts", "apexcharts", "vue3-apexcharts"],
                        "vendor-animations": ["gsap", "swiper"],
                        "vendor-utils": ["date-fns", "countup.js"],
                    },
                },
            },
        },
        // Optimize dependency pre-bundling
        optimizeDeps: {
            include: ["vue", "pinia", "echarts", "apexcharts"],
        },
    },
    build: {
        format: "file",
    },
});

const createDirectories = async () => {
    try {
        await Promise.all([fs.mkdir(buildAssetsDir, { recursive: true }), fs.mkdir(publicDir, { recursive: true })]);
    } catch (e) {
        console.log("Failed to create buildAssetsDir", e);
    }
};

const handleOGImage = async (username: string, year: string, pngBuffer: Buffer) => {
    console.log(`Generating wrapped.png for ${username}/${year} in ${buildAssetsDir}/wrapped.png`);
    await sharp(pngBuffer).resize(1200, 630).toFile(`${buildAssetsDir}/wrapped.png`);
    await copyFile(`${buildAssetsDir}/wrapped.png`, `${publicDir}/wrapped.png`);
    console.log("✅ Wrapped.png generated");
};

const handleFavicons = async () => {
    const faviconDir = "./src/assets/favicons";
    console.log(`Copying favicons from ${faviconDir} to ${buildAssetsDir}`);
    const faviconFiles = await fs.readdir(faviconDir);
    for (const faviconFile of faviconFiles) {
        await Promise.all([
            copyFile(`${faviconDir}/${faviconFile}`, `${buildAssetsDir}/${faviconFile}`),
            copyFile(`${faviconDir}/${faviconFile}`, `${publicDir}/${faviconFile}`),
        ]);
    }
    console.log("✅ Favicons copied to public/");
};
