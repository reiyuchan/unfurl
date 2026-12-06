/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundledConfig } from './helpers';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : [path];
  });
}

describe('specification compliance', () => {
  it('keeps provider mappings out of application source', () => {
    const needles = new Set(
      bundledConfig.providers.flatMap((provider) => [
        ...provider.sourceDomains,
        ...provider.hosts.map((host) => host.hostname),
      ]),
    );
    const offenders: string[] = [];
    for (const file of sourceFiles('src')) {
      const text = readFileSync(file, 'utf8');
      for (const needle of needles) {
        if (text.includes(needle)) offenders.push(`${file} contains ${needle}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('never reads or polls the clipboard', () => {
    const offenders = sourceFiles('src').filter((file) =>
      /clipboard\.readText|clipboardRead/.test(readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});
