import { node } from '@inixiative/config/tsup';

export default node({
  entry: ['src/index.ts', 'src/async.ts'],
  minify: true,
  treeshake: true,
  // Browser bundles load the root entry; lodash-es is bundled so CJS consumers never require() ESM.
  platform: 'neutral',
});
