/**
 * Postinstall Rollup Native -> WASM Fallback Patch
 *
 * Why this exists:
 * Rollup v4 uses optional platform-specific native bindings (`@rollup/rollup-*`).
 * On Android/Termux, restricted Windows sandboxes, and musl/unsupported CPU arches,
 * those native binaries fail to load at build time. When that happens, this script
 * inserts a fallback to `@rollup/wasm-node` inside `rollup/dist/native.js` so
 * `npm run build` and `vite` continue to work out-of-the-box without failing install.
 */
const fs = require('fs');
const path = require('path');

const nativePath = path.join(__dirname, 'node_modules', 'rollup', 'dist', 'native.js');
if (fs.existsSync(nativePath)) {
  const content = fs.readFileSync(nativePath, 'utf8');
  if (!content.includes('@rollup/wasm-node')) {
    const targetPattern =
      /const requireWithFriendlyError = id => \{\r?\n\ttry \{\r?\n\t\treturn require\(id\);\r?\n\t\} catch \(error\) \{/;
    if (targetPattern.test(content)) {
      const patched = content.replace(
        targetPattern,
        "const requireWithFriendlyError = id => {\n\ttry {\n\t\treturn require(id);\n\t} catch (error) {\n\t\ttry { return require('@rollup/wasm-node/dist/native.js'); } catch (wasmErr) {}"
      );
      fs.writeFileSync(nativePath, patched, 'utf8');
      console.log('Patched rollup to fallback to @rollup/wasm-node');
    }
  }
}
