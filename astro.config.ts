import tailwind from "@astrojs/tailwind";
import vue from "@astrojs/vue";
import { defineConfig } from "astro/config";
import svgLoader from "vite-svg-loader";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import fs, { copyFile } from "node:fs/promises";
import sharp from "sharp";

const buildAssetsDir = "tmp/assets";

// https://astro.build/config
export default defineConfig({
	outDir: "public",
	publicDir: buildAssetsDir,
	integrations: [
		tailwind(),
		vue({}),
		{
			name: "og-images",
			hooks: {
				"astro:build:done": async () => {
					const year = process.env.PUBLIC_GITLAB_YEAR;
					const username = process.env.PUBLIC_GITLAB_USERNAME;
					
					// Fetch Roboto font from Google Fonts
					const fontResponse = await fetch(
						"https://fonts.googleapis.com/css2?family=Roboto:wght@900&display=swap"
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
									backgroundImage: "linear-gradient(45deg, rgba(102, 102, 196, 0.1) 0%, rgba(252, 109, 38, 0.1) 100%)",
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
						}
					);

					const resvg = new Resvg(svg);
					const pngData = resvg.render();
					const pngBuffer = pngData.asPng();

					await fs.mkdir(buildAssetsDir, { recursive: true });
          console.log(`Generating wrapped.png for ${username} in ${buildAssetsDir}/wrapped.png`)
					await sharp(pngBuffer)
						.resize(1200, 630)
						.toFile(`${buildAssetsDir}/wrapped.png`);
          const faviconDir = "./src/assets/favicons"
          console.log(`Copying favicons from ${faviconDir} to ${buildAssetsDir}`)
          const faviconFiles = await fs.readdir(faviconDir)
          for (const faviconFile of faviconFiles) {
            await copyFile(`${faviconDir}/${faviconFile}`, `${buildAssetsDir}/${faviconFile}`)
          }
          try {
            await fs.mkdir('public/', { recursive: true })
          } catch (e) {
            console.log("Failed to create public/ directory", e)
          }
          console.log("Also copying favicons to public/")
          for (const faviconFile of faviconFiles) {
            await copyFile(`${faviconDir}/${faviconFile}`, `public/${faviconFile}`)
          }

				},
			},
		},
	],
	vite: {
		assetsInclude: ["**/*.svg"],
		plugins: [svgLoader()],
		build: {
			emptyOutDir: true,
		},
	},
});
