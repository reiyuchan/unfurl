import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });

const shared = {
  bundle: true,
  sourcemap: false,
  target: 'chrome109',
  logLevel: 'info',
};

await build({
  ...shared,
  entryPoints: { background: 'src/background.ts' },
  outdir: 'dist',
  format: 'esm',
});

for (const [name, entry] of Object.entries({
  content: 'src/content.ts',
  offscreen: 'src/offscreen.ts',
  popup: 'src/ui/popup.ts',
  options: 'src/ui/options.ts',
})) {
  await build({
    ...shared,
    entryPoints: { [name]: entry },
    outdir: 'dist',
    format: 'iife',
  });
}

// Branding art is referenced from the README and is not used at runtime.
await cp('public', 'dist', {
  recursive: true,
  filter: (source) => !/logo\.(png|jpg)$/i.test(source),
});
