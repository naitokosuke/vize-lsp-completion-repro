import { defineConfig } from "@vizejs/vite-plugin/vite-plus";

export default defineConfig({}).withVue({
  typeChecker: {
    enabled: true,
    tsrsPath: "./node_modules/@tsrs/darwin-arm64/tsrs",
  },
});
