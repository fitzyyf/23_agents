import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// CENTER_ORIGIN：center-server 的实际地址（后端成员可通过环境变量对齐，默认 127.0.0.1:8787）
const centerOrigin = process.env.CENTER_ORIGIN ?? "http://127.0.0.1:8787";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": { target: centerOrigin, changeOrigin: true },
    },
  },
});
