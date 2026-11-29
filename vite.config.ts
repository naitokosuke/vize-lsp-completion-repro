import { defineConfig } from "@vizejs/vite-plugin/vite-plus";
import VueRouter from "vue-router/vite";

export default defineConfig({
  plugins: [VueRouter()],
}).withVue({
  typeChecker: {
    enabled: true,
    tsrsPath: "./node_modules/@tsrs/darwin-arm64/tsrs",
  },
});
