import { describe, expect, it } from 'vitest';
import { hasOffscreenSupport } from '../src/platform/browser';

describe('platform feature detection', () => {
  it('detects the Chrome-only offscreen clipboard fallback', () => {
    expect(hasOffscreenSupport({})).toBe(false);
    expect(hasOffscreenSupport({ offscreen: undefined })).toBe(false);
    expect(hasOffscreenSupport({ offscreen: {} })).toBe(true);
  });
});
