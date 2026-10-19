import fs from 'node:fs';
import path from 'node:path';

import { coreHandlers } from './handlers';
import { featureMockHandlers, featureMockModules, mockHandlers } from './registry';

const featuresDir = path.resolve(__dirname, '../features');
const featureFolders = fs
  .readdirSync(featuresDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

describe('mock registry', () => {
  it('discovers every feature folder through its index.ts', () => {
    const discovered = Object.keys(featureMockModules)
      .map((key) => key.split('/').at(-2))
      .sort();
    expect(discovered).toEqual(featureFolders);
  });

  it('every feature exports mockHandlers from its index', () => {
    for (const [key, mod] of Object.entries(featureMockModules)) {
      expect(Array.isArray(mod.mockHandlers), key).toBe(true);
    }
  });

  it('collects every feature handler after the core handlers', () => {
    const fromFeatures = Object.values(featureMockModules).flatMap((m) => m.mockHandlers ?? []);
    expect(featureMockHandlers).toEqual(fromFeatures);
    expect(mockHandlers).toEqual([...coreHandlers, ...fromFeatures]);
  });
});
