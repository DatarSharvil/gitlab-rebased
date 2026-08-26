import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		environment: "node",
		include: ["src/**/*.test.ts"],
		// The CLI's own output directory holds a real wrapped run; never collect from it.
		exclude: ["node_modules", "dist", "public", "tmp", ".astro"],
	},
});
