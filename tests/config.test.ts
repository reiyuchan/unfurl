import { describe, expect, it } from 'vitest';
import rawConfig from '../config/providers.json';
import { parseProviderConfig } from '../src/config/parse';

function clone(): unknown {
  return structuredClone(rawConfig);
}

describe('provider configuration validation', () => {
  it('loads the bundled configuration without issues', () => {
    const { config, issues } = parseProviderConfig(rawConfig);
    expect(issues).toEqual([]);
    expect(config?.version).toBe(1);
    expect(config?.providers.length).toBe(8);
    expect(config?.providers.find((provider) => provider.id === 'twitter-x')?.sourceDomains).toEqual([
      'x.com',
      'twitter.com',
    ]);
  });

  it('rejects a malformed root document safely', () => {
    expect(parseProviderConfig(null).config).toBeNull();
    expect(parseProviderConfig([]).config).toBeNull();
    expect(parseProviderConfig({ version: 0, providers: [] }).config).toBeNull();
    expect(parseProviderConfig({ version: 1 }).config).toBeNull();
  });

  it('rejects invalid hostnames and duplicate ids', () => {
    const withScheme = clone() as { providers: Array<Record<string, unknown>> };
    withScheme.providers[0]!.hosts = [
      { id: 'primary', hostname: 'https://bskx.app/path', enabledByDefault: true },
    ];
    expect(parseProviderConfig(withScheme).config?.providers.length).toBe(7);

    const duplicateProvider = clone() as { providers: Array<Record<string, unknown>> };
    duplicateProvider.providers.push(structuredClone(duplicateProvider.providers[0]!));
    expect(parseProviderConfig(duplicateProvider).config?.providers.length).toBe(8);

    const duplicateHost = clone() as { providers: Array<Record<string, unknown>> };
    const hosts = duplicateHost.providers[0]!.hosts as Array<Record<string, unknown>>;
    hosts[1]!.id = hosts[0]!.id;
    expect(parseProviderConfig(duplicateHost).config?.providers.length).toBe(7);

    const duplicateDomain = clone() as { providers: Array<Record<string, unknown>> };
    duplicateDomain.providers[1]!.sourceDomains = ['bsky.app'];
    expect(parseProviderConfig(duplicateDomain).config?.providers.length).toBe(7);
  });

  it('rejects a provider with a missing or invalid field but keeps the rest', () => {
    const raw = clone() as { providers: Array<Record<string, unknown>> };
    raw.providers[0]!.name = '';
    const { config, issues } = parseProviderConfig(raw);
    expect(config?.providers.length).toBe(7);
    expect(config?.providers.some((provider) => provider.id === 'bsky')).toBe(false);
    expect(issues.length).toBeGreaterThan(0);
  });

  it('ignores unknown fields', () => {
    const raw = clone() as Record<string, unknown>;
    raw.future = { anything: true };
    (raw.providers as Array<Record<string, unknown>>)[0]!.future = 1;
    const { config, issues } = parseProviderConfig(raw);
    expect(issues).toEqual([]);
    expect(config?.providers.length).toBe(8);
  });
});
