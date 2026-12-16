import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { componentTagger } from "lovable-tagger";

// smiles-drawer 2.1.x ships src/GaussDrawer.js with an ES `import` of chroma-js
// next to `module.exports`. Rollup then treats the file as an ES module, keeps
// `module.exports = ...` as is, and the bundle throws "module is not defined"
// on load, blanking every screen that draws questions (battle, solo, practice,
// results). Turning that one import into a require() makes the file plain
// CommonJS, which the build converts like the rest of the package. The dev
// server pre-bundles with esbuild, which copes on its own, so this is build-only.
function fixSmilesDrawerMixedModule(): Plugin {
  const target = /[\\/]smiles-drawer[\\/]src[\\/]GaussDrawer\.js$/;
  const chromaImport = /^import\s+chroma\s+from\s+["']chroma-js["'];?/m;
  return {
    name: "fix-smiles-drawer-mixed-module",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      if (!target.test(id)) return null;
      if (!chromaImport.test(code)) {
        if (/^\s*import\s/m.test(code) && code.includes("module.exports")) {
          this.warn("smiles-drawer GaussDrawer.js still mixes import and module.exports; the build may crash on load.");
        }
        return null;
      }
      return { code: code.replace(chromaImport, 'const chroma = require("chroma-js")'), map: null };
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    fixSmilesDrawerMixedModule(),
    react(),
    mode === 'development' &&
    componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // The app logs heavily while debugging. Drop log/debug calls from production
  // builds (they cost time on slow phones); warnings and errors are kept.
  esbuild: mode === 'production' ? { pure: ['console.log', 'console.debug'] } : undefined,
  // Some dependencies contain mixed ESM + CommonJS syntax. This handles require()
  // inside ES files; module.exports inside an ES file is not covered (see
  // fixSmilesDrawerMixedModule above).
  build: {
    commonjsOptions: {
      transformMixedEsModules: true,
      // Keep the default behavior (process node_modules) while enabling mixed-module handling.
      include: [/node_modules/],
    },
  },
}));
