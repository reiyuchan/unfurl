import { describe, expect, it } from 'vitest';
import { hostnameMatches, isValidHostname, normalizeHostname } from '../src/config/hostname';
import type { ProviderConfig } from '../src/config/types';
import {
  findProviderForHostname,
  isAlternativeHostname,
  isExcludedHostname,
} from '../src/providers/match';
import { parseHttpUrl, replaceUrlHostname } from '../src/transform/url';
import { bundledConfig } from './helpers';

describe('hostname matching', () => {
  it('normalizes case and trailing dots', () => {
    expect(normalizeHostname('BSKY.App.')).toBe('bsky.app');
    expect(hostnameMatches('WWW.BSKY.APP', 'bsky.app')).toBe(true);
    expect(hostnameMatches('bsky.app.', 'bsky.app')).toBe(true);
  });

  it('matches exact domains and real subdomains only', () => {
    expect(hostnameMatches('bsky.app', 'bsky.app')).toBe(true);
    expect(hostnameMatches('notbsky.app', 'bsky.app')).toBe(false);
    expect(hostnameMatches('bsky.app.evil.test', 'bsky.app')).toBe(false);
  });

  it('validates bare hostnames', () => {
    expect(isValidHostname('bsky.app')).toBe(true);
    expect(isValidHostname('https://bsky.app')).toBe(false);
    expect(isValidHostname('bsky.app/path')).toBe(false);
    expect(isValidHostname('bsky.app:443')).toBe(false);
    expect(isValidHostname('bad host')).toBe(false);
    expect(isValidHostname('-bsky.app')).toBe(false);
    expect(isValidHostname('')).toBe(false);
  });

  it('resolves the most specific provider deterministically', () => {
    const config: ProviderConfig = {
      version: 1,
      providers: [
        {
          id: 'wide',
          name: 'Wide',
          enabledByDefault: true,
          sourceDomains: ['example.test'],
          hosts: [{ id: 'h', hostname: 'wide.test', enabledByDefault: true }],
          healthCheck: { mode: 'reachability', timeoutMs: 1, successTtlSeconds: 1, failureTtlSeconds: 1 },
        },
        {
          id: 'narrow',
          name: 'Narrow',
          enabledByDefault: true,
          sourceDomains: ['sub.example.test'],
          hosts: [{ id: 'h', hostname: 'narrow.test', enabledByDefault: true }],
          healthCheck: { mode: 'reachability', timeoutMs: 1, successTtlSeconds: 1, failureTtlSeconds: 1 },
        },
      ],
    };
    expect(findProviderForHostname(config, 'deep.sub.example.test')?.provider.id).toBe('narrow');
    expect(findProviderForHostname(config, 'other.example.test')?.provider.id).toBe('wide');
  });

  it('maps every configured source domain to its provider', () => {
    for (const provider of bundledConfig.providers) {
      for (const domain of provider.sourceDomains) {
        expect(findProviderForHostname(bundledConfig, domain)?.provider.id).toBe(provider.id);
      }
    }
    expect(findProviderForHostname(bundledConfig, 'twitter.com')?.provider.id).toBe('twitter-x');
    expect(findProviderForHostname(bundledConfig, 'unknown.test')).toBeNull();
  });

  it('detects configured alternative hosts and exclusions', () => {
    expect(isAlternativeHostname(bundledConfig, 'FIXVX.COM.')).toBe(true);
    expect(isAlternativeHostname(bundledConfig, 'x.com')).toBe(false);
    expect(isExcludedHostname(['bsky.app'], 'www.bsky.app')).toBe(true);
    expect(isExcludedHostname(['bsky.app'], 'notbsky.app')).toBe(false);
  });
});

describe('URL transformation', () => {
  it('replaces only the hostname and preserves the rest', () => {
    const url = parseHttpUrl('https://x.com/user/status/1?ref=abc#reply')!;
    expect(replaceUrlHostname(url, 'fixvx.com')).toBe(
      'https://fixvx.com/user/status/1?ref=abc#reply',
    );
  });

  it('preserves an explicit port', () => {
    const url = parseHttpUrl('https://reddit.com:8443/r/test?a=1')!;
    expect(replaceUrlHostname(url, 'rxddit.com')).toBe('https://rxddit.com:8443/r/test?a=1');
  });

  it('keeps http and userinfo intact', () => {
    const url = parseHttpUrl('http://user:pass@x.com/a')!;
    expect(replaceUrlHostname(url, 'fixupx.com')).toBe('http://user:pass@fixupx.com/a');
  });

  it('rejects non-http URLs and invalid candidates', () => {
    expect(parseHttpUrl('ftp://x.com/a')).toBeNull();
    expect(parseHttpUrl('not a url')).toBeNull();
    const url = parseHttpUrl('https://x.com/a')!;
    expect(replaceUrlHostname(url, 'bad host')).toBeNull();
  });
});
