#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { prepareIllustrationPreview, verifyIllustrationPreview, promoteIllustrationPreview } from './lib/illustration-preview.mjs';
import { startPreviewServer } from './lib/local-preview-server.mjs';

let server;
const close = async () => { await server?.close(); };
process.on('SIGINT', close);
process.on('SIGTERM', close);
try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    'spike-root': { type: 'string' }, manifest: { type: 'string' },
    digest: { type: 'string' }, 'approval-ref': { type: 'string' }
  } });
  if (positionals.length !== 1) throw new Error('Use prepare --spike-root <path>, serve --manifest <path> --digest <sha256>, or promote --manifest <path> --digest <sha256> --approval-ref <Hui chat reference>.');
  const [action] = positionals;
  if (action === 'prepare' && values['spike-root']) {
    console.log(JSON.stringify(await prepareIllustrationPreview({ spikeRoot: values['spike-root'] })));
  } else if (action === 'serve' && values.manifest && values.digest) {
    const manifest = await verifyIllustrationPreview({ manifestPath: values.manifest, digest: values.digest });
    server = await startPreviewServer({ siteRoot: join(process.cwd(), manifest.directory, 'site/client'), expectedFiles: manifest.builtClientFiles, compositeDigest: manifest.compositeDigest });
    console.log(JSON.stringify({ url: `${server.url}#exercise-library`, identity: server.identity }));
  } else if (action === 'promote' && values.manifest && values.digest && values['approval-ref']) {
    console.log(JSON.stringify(await promoteIllustrationPreview({ manifestPath: values.manifest, digest: values.digest,
      approval: { approvedBy: 'Hui', previewDigest: values.digest, approvalRef: values['approval-ref'] } })));
  } else throw new Error('Missing or unsupported illustration integration arguments.');
} catch (error) {
  console.error(error.message); await close(); process.exitCode = 1;
}
