import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

const targets = {
  chrome: { target: 'chrome109', withOffscreen: true },
  firefox: { target: 'firefox115', withOffscreen: false },
};

const selected = process.argv[2];
if (selected && !targets[selected]) {
  throw new Error(`Unknown build target "${selected}"; expected chrome or firefox.`);
}

const manifest = JSON.parse(await readFile('public/manifest.json', 'utf8'));

const firefoxManifest = {
  ...manifest,
  permissions: manifest.permissions.filter((permission) => permission !== 'offscreen'),
  background: { scripts: ['background.js'] },
  browser_specific_settings: {
    gecko: {
      id: 'unfurl@extension.local',
      // 142+ covers data_collection_permissions on both desktop and Android.
      strict_min_version: '142.0',
      // Required for AMO submissions: Unfurl collects and transmits no data.
      data_collection_permissions: { required: ['none'] },
    },
  },
};

await rm(selected ? `dist/${selected}` : 'dist', { recursive: true, force: true });

for (const [name, { target, withOffscreen }] of Object.entries(targets)) {
  if (selected && selected !== name) continue;

  const outdir = `dist/${name}`;
  await mkdir(outdir, { recursive: true });

  await build({
    bundle: true,
    sourcemap: false,
    target,
    logLevel: 'info',
    outdir,
    // Classic IIFE lets Firefox MV3 event pages load the background script.
    format: 'iife',
    // Firefox has no offscreen API, so strip that code from its bundle.
    define: { __UNFURL_OFFSCREEN__: withOffscreen ? 'true' : 'false' },
    entryPoints: {
      background: 'src/background.ts',
      content: 'src/content.ts',
      popup: 'src/ui/popup.ts',
      options: 'src/ui/options.ts',
      ...(withOffscreen ? { offscreen: 'src/offscreen.ts' } : {}),
    },
  });

  // Branding art is referenced from the README and is not used at runtime.
  await cp('public', outdir, {
    recursive: true,
    filter: (source) => {
      const file = basename(source);
      if (/logo\.(png|jpg)$/i.test(file)) return false;
      if (file === 'manifest.json') return false;
      if (!withOffscreen && /^offscreen\./.test(file)) return false;
      return true;
    },
  });

  const outputManifest = withOffscreen ? manifest : firefoxManifest;
  await writeFile(`${outdir}/manifest.json`, `${JSON.stringify(outputManifest, null, 2)}\n`);
}
