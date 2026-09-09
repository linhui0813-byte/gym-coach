#!/usr/bin/env node
import { startCatalogPreview, startPrepublishPreview } from "./lib/local-preview-server.mjs";

const args = process.argv.slice(2);
let session;
let closing = false;
async function close() {
  closing = true;
  if (session) await session.close();
  if (process.connected) process.disconnect();
}
process.on("SIGINT", () => { close().catch(error => { console.error(error.message); process.exitCode = 1; }); });
process.on("SIGTERM", () => { close().catch(error => { console.error(error.message); process.exitCode = 1; }); });
process.on("disconnect", () => { close().catch(error => { console.error(error.message); process.exitCode = 1; }); });
process.on("message", message => { if (message === "close") close().catch(error => { console.error(error.message); process.exitCode = 1; }); });

try {
  if (args.length === 1 && args[0] === "--catalog") session = await startCatalogPreview();
  else if (args.length === 4 && args[0] === "--manifest" && args[2] === "--digest") {
    session = await startPrepublishPreview({ manifestPath: args[1], compositeDigest: args[3] });
  } else throw new Error("USAGE: node scripts/serve-preview.mjs --catalog | --manifest <manifest.json> --digest <composite-sha256>");
  if (closing) await close();
  else {
    const ready = { url: session.url, identity: session.identity };
    if (process.send) process.send(ready);
    else process.stdout.write(`${JSON.stringify(ready)}\n`);
  }
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  await close();
  process.exitCode = 1;
}
