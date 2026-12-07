import { describe, expect, it } from 'vitest';
import manifestJson from '../public/manifest.json';
import { bundledConfig } from './helpers';

const manifest = manifestJson as {
  manifest_version: number;
  permissions: string[];
  host_permissions: string[];
  background: { service_worker: string };
  action: { default_popup: string };
  options_ui: { page: string; open_in_tab: boolean };
  content_scripts: Array<{ matches: string[]; js: string[]; run_at: string }>;
  icons: Record<string, string>;
};

function expectedHostPermissions(): string[] {
  const hosts = new Set<string>();
  for (const provider of bundledConfig.providers) {
    for (const host of provider.hosts) {
      hosts.add(`https://${host.hostname}/*`);
      hosts.add(`https://*.${host.hostname}/*`);
    }
  }
  return [...hosts].sort();
}

function expectedContentScriptMatches(): string[] {
  const matches = new Set<string>();
  for (const provider of bundledConfig.providers) {
    for (const domain of provider.sourceDomains) {
      matches.add(`*://${domain}/*`);
      matches.add(`*://*.${domain}/*`);
    }
  }
  return [...matches].sort();
}

describe('manifest', () => {
  it('uses a Manifest V3 service worker', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.background).toEqual({ service_worker: 'background.js' });
  });

  it('requests only implemented, least-privilege permissions', () => {
    expect([...manifest.permissions].sort()).toEqual(
      ['activeTab', 'clipboardWrite', 'contextMenus', 'notifications', 'offscreen', 'scripting', 'storage'].sort(),
    );
    expect(manifest.permissions).not.toContain('clipboardRead');
    expect(manifest.permissions).not.toContain('tabs');
  });

  it('limits host permissions to configured alternative hosts', () => {
    expect([...manifest.host_permissions].sort()).toEqual(expectedHostPermissions());
    expect(manifest.host_permissions.some((permission) => permission.includes('<all_urls>'))).toBe(
      false,
    );
  });

  it('injects the content script only on configured source domains', () => {
    expect(manifest.content_scripts).toHaveLength(1);
    const [script] = manifest.content_scripts;
    expect(script?.js).toEqual(['content.js']);
    expect(script?.run_at).toBe('document_start');
    expect([...(script?.matches ?? [])].sort()).toEqual(expectedContentScriptMatches());
    expect(script?.matches).not.toContain('<all_urls>');
  });

  it('points the UI at packaged pages', () => {
    expect(manifest.action.default_popup).toBe('popup.html');
    expect(manifest.options_ui).toEqual({ page: 'options.html', open_in_tab: true });
    expect(manifest.icons['128']).toBe('icon128.png');
  });
});
