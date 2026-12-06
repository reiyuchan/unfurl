import { describe, expect, it } from 'vitest';
import { extractSingleHttpUrl, isTransformableText } from '../src/clipboard/candidate';
import { HealthChecker } from '../src/health/health';
import { resolveReplacementUrl } from '../src/resolve';
import { bundledConfig, response, testConfig, testPreferences } from './helpers';

describe('clipboard candidate detection', () => {
  it('accepts exactly one HTTP(S) URL', () => {
    expect(extractSingleHttpUrl('https://x.com/a')).toBe('https://x.com/a');
    expect(extractSingleHttpUrl('  http://bsky.app/profile/a\n')).toBe('http://bsky.app/profile/a');
  });

  it('rejects prose, multiple URLs, other schemes and malformed text', () => {
    expect(extractSingleHttpUrl('look at https://x.com/a')).toBeNull();
    expect(extractSingleHttpUrl('https://x.com/a https://x.com/b')).toBeNull();
    expect(extractSingleHttpUrl('https://x.com/a\nhttps://x.com/b')).toBeNull();
    expect(extractSingleHttpUrl('https://x.com/a,https://x.com/b')).toBeNull();
    expect(extractSingleHttpUrl('ftp://x.com/a')).toBeNull();
    expect(extractSingleHttpUrl('mailto:someone@example.com')).toBeNull();
    expect(extractSingleHttpUrl('not a url')).toBeNull();
    expect(extractSingleHttpUrl('')).toBeNull();
  });

  it('only marks supported, not-yet-transformed URLs for interception', () => {
    expect(isTransformableText('https://x.com/a', bundledConfig)).toBe(true);
    expect(isTransformableText('https://www.reddit.com/r/test', bundledConfig)).toBe(true);
    expect(isTransformableText('https://fixvx.com/a', bundledConfig)).toBe(false);
    expect(isTransformableText('https://example.com/a', bundledConfig)).toBe(false);
    expect(isTransformableText('https://notbsky.app/a', bundledConfig)).toBe(false);
    expect(isTransformableText('copy https://x.com/a', bundledConfig)).toBe(false);
  });

  it('transforms an accepted copy through the shared resolver', async () => {
    const config = testConfig();
    const health = new HealthChecker({
      fetchFn: async () => response(200),
      now: () => 1000,
      random: () => 0.5,
    });
    const text = extractSingleHttpUrl('https://source.test/a?b=1#c');
    expect(text).not.toBeNull();
    if (!text) throw new Error('expected a candidate');

    expect(isTransformableText(text, config)).toBe(true);
    const result = await resolveReplacementUrl(text, {
      config,
      preferences: testPreferences(config),
      health,
      now: () => 1000,
    });
    expect(result.changed).toBe(true);
    expect(result.url).toBe('https://a.test/a?b=1#c');
  });
});
