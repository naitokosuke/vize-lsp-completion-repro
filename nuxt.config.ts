// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },
  modules: ["@vizejs/nuxt"],
  future: {
    compatibilityVersion: 5,
  },
  typescript: {
    tsConfig: {
      compilerOptions: {
        // https://vizejs.dev/guide/experimental-router-types/
        types: ["vue-router/auto-routes"],
      },
    },
  },
});
