/** @type {import('tailwindcss').Config} */
export default {
	content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}", "./node_modules/flowbite/**/*.js"],
	darkMode: "class",
	theme: {
		extend: {
			colors: {
				gitlab: {
					orange: "#FC6D26",
					red: "#E24329",
					yellow: "#FCA326",
					purple: "#6B4FBB",
					blue: "#428FDC",
					darkblue: "#292961",
				},
			},
		},
	},
	plugins: [import("flowbite/plugin.js")],
};
