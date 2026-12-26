import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default {
  plugins: [react(), tailwind()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          validation: ["zod", "react-hook-form"],
          navigation: ["react-router-dom", "react-redux", "@reduxjs/toolkit"],
          motion: ["framer-motion"],
        },
      },
    },
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:5000",
      "/socket.io": { target: "http://127.0.0.1:5000", ws: true },
    },
  },
};
