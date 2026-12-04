import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const API_TARGET = `http://127.0.0.1:${process.env.PORT || 3002}`;

export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist-editor" },
  server: {
    port: 3000,
    strictPort: true,
    proxy: Object.fromEntries(
      ["/api", "/uploads", "/renders", "/user-assets", "/project-assets", "/project-renders", "/brand-assets"].map(
        (p) => [p, { target: API_TARGET, changeOrigin: true }],
      ),
    ),
  },
});
