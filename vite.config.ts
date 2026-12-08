import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';
import pkg from './package.json';

function preloadCriticalFontsPlugin(basePath: string): Plugin {
  const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return {
    name: 'vectordesk-preload-critical-fonts',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const interWoff2 = Object.keys(ctx.bundle).find((key) =>
          /assets\/inter-latin-wght-normal.*\.woff2$/.test(key)
        );
        if (!interWoff2) return html;
        const preloadTag = `    <link rel="preload" as="font" type="font/woff2" href="${normalizedBase}${interWoff2}" crossorigin />\n`;
        return html.replace('  </head>', `${preloadTag}  </head>`);
      },
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const base = process.env.VERCEL ? '/' : '/orthoview-3d/';
  return {
    plugins: [
      react(),
      preloadCriticalFontsPlugin(base),
      ...(mode === 'analyze'
        ? [
            visualizer({
              filename: 'dist/stats.html',
              gzipSize: true,
              brotliSize: true,
              open: false,
            }),
          ]
        : []),
    ],
    base,
    resolve: {
      dedupe: ['three'],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-three': ['three', 'three-bvh-csg'],
            'vendor-react': ['react', 'react-dom'],
            'vendor-icons': ['lucide-react'],
            'render-core': [
              './src/render/core/index.ts',
              './src/render/lighting/StudioLighting.ts',
              './src/render/lighting/solar.ts',
              './src/render/lighting/sunSky.ts',
              './src/render/post/SafeGTAOPass.ts',
              './src/render/post/PostPipeline.ts',
              './src/render/scenes/buildingScene.ts',
              './src/render/scenes/siteScene.ts',
              './src/render/scenes/interiorScene.ts',
              './src/render/interior/furnitureCatalog.ts',
              './src/render/controls/walkthrough.ts',
            ],
            'render-pack': [
              './src/render/materials/library.ts',
              './src/render/materials/uv.ts',
              './src/render/materials/procedural/ProceduralMaterials.ts',
              './src/render/assets/manifest.ts',
              './src/render/assets/textureLoader.ts',
            ],
          },
        },
      },
    },
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    server: {
      port: 5173,
      host: true,
    },
  };
});
