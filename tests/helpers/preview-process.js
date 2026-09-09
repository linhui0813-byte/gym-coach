import { fork } from "node:child_process";
import { resolve } from "node:path";

export async function startPreviewProcess() {
  const child = fork(resolve("scripts/serve-preview.mjs"), ["--catalog"], {
    stdio: ["ignore", "pipe", "pipe", "ipc"], execArgv: [],
    cwd: process.env.GYM_COACH_E2E_PROJECT_ROOT ?? process.cwd()
  });
  let log = "";
  const collect = chunk => { log = (log + chunk).slice(-12000); };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);
  const exited = new Promise(resolve => child.once("exit", (code, signal) => resolve({ code, signal })));
  let timer;
  try {
    const ready = await Promise.race([
      new Promise((resolve, reject) => { child.once("message", resolve); child.once("error", reject); }),
      exited.then(result => { throw new Error(`PREVIEW_PROCESS_EXITED: ${JSON.stringify(result)} ${log}`); }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`PREVIEW_PROCESS_TIMEOUT: ${log}`)), 110000); })
    ]);
    if (!ready?.url || !ready.identity?.runId) throw new Error("PREVIEW_PROCESS_IDENTITY_MISSING");
    return { ...ready, async close() {
      if (child.connected) child.send("close");
      const result = await exited;
      if (result.code !== 0) throw new Error(`PREVIEW_PROCESS_CLOSE_FAILED: ${JSON.stringify(result)} ${log}`);
    } };
  } catch (error) {
    if (child.connected) child.disconnect();
    else if (child.exitCode === null) child.kill("SIGTERM");
    await exited;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
