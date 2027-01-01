import { defineConfig } from "vite";
import { networkInterfaces } from "node:os";
const lan = Object.values(networkInterfaces())
  .flat()
  .find(
    (ip) =>
      ip?.family === "IPv4" &&
      !ip.internal &&
      ip.address.startsWith("192.168."),
  )?.address;
export default defineConfig({
  define: { "import.meta.env.DEV_LAN": JSON.stringify(lan || "") },
  base: "/GameHub/",
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.dev.vars*",
        "**/.wrangler/**",
      ],
    },
    proxy: {
      "/solo": { target: "http://127.0.0.1:8787", changeOrigin: true },
      "/rooms/": {
        target: "http://127.0.0.1:8787",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
