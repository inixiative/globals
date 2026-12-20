import { node } from '@inixiative/config/tsup';

export default node({
  entry: { index: 'src/index.ts', async: 'src/engineGlobalsAsyncStorage.ts' },
  minify: true,
  treeshake: true,
  platform: 'neutral',
});
