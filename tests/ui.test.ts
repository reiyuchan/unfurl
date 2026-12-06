import { describe, expect, it } from 'vitest';
import { formatActivity, formatHostStatus } from '../src/ui/common';

describe('host status wording', () => {
  it('never presents reachability as a guaranteed preview', () => {
    const reachable = 'Host reachable; preview rendering not verified.';
    expect(formatHostStatus('healthy')).toBe(reachable);
    expect(formatHostStatus('previewUnknown')).toBe(reachable);
    expect(formatHostStatus('unhealthy')).toBe('Temporarily unavailable.');
    expect(formatHostStatus('unknown')).toBe('Not checked.');
  });
});

describe('recent activity wording', () => {
  it('summarizes outcomes without a URL', () => {
    expect(
      formatActivity({
        at: 1,
        outcome: 'transformed',
        providerName: 'Twitter / X',
        hostname: 'fixupx.com',
        usedFallback: true,
      }),
    ).toBe('Twitter / X → fixupx.com (alternate)');
    expect(formatActivity({ at: 1, outcome: 'original', providerName: 'Reddit' })).toBe(
      'Reddit: copied the original link',
    );
    expect(formatActivity({ at: 1, outcome: 'original' })).toBe('Copied the original link');
  });
});
