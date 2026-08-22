import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { access, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { stableJsonStringify } from "./routine-data.mjs";
import {
  buildYouTubeEvidencePacket,
  parseYouTubeUrl,
  readYouTubePageDocument
} from "./youtube-evidence.mjs";

const EGO_RESULT_PREFIX = "GYM_COACH_EVIDENCE=";

function oneLine(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function isInside(basePath, targetPath) {
  return targetPath === basePath || targetPath.startsWith(`${basePath}${sep}`);
}

async function pathExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

function runEgoProgram(program, { egoCommand = "ego-browser", timeoutMs = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const quotedCommand = `'${String(egoCommand).replaceAll("'", "'\\''")}'`;
    const shellCommand = `${quotedCommand} nodejs <<'GYM_COACH_EGO'\n${program}\nGYM_COACH_EGO`;
    const child = spawn("/bin/zsh", ["-fc", shellCommand], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`EGO_BROWSER_TIMEOUT: exceeded ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new Error(`EGO_BROWSER_FAILED: ${error.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`EGO_BROWSER_FAILED: ${oneLine(stderr) || `exit ${code}`}`));
        return;
      }
      resolve(`${stdout}\n${stderr}`);
    });
  });
}

export function buildEgoCaptureProgram(canonicalUrl, taskSpaceName) {
  const readPageExpression = `(${readYouTubePageDocument.toString()})(document, location.href)`;
  return `
const task = await useOrCreateTaskSpace(${JSON.stringify(taskSpaceName)});
await openOrReuseTab(${JSON.stringify(canonicalUrl)}, { wait: true, timeout: 30 });
await new Promise((resolve) => setTimeout(resolve, 1500));
for (let attempt = 0; attempt < 20; attempt += 1) {
  const expanded = await js(\`(() => {
    const buttons = [...document.querySelectorAll('button, [role="button"]')];
    const more = document.querySelector('ytd-watch-metadata #description-inline-expander #expand')
      || buttons.find(
        (button) => button.offsetParent !== null && button.textContent.trim() === '...more'
      );
    if (more) more.click();
    return Boolean(more);
  })()\`);
  if (expanded) break;
  await new Promise((resolve) => setTimeout(resolve, 250));
}
await new Promise((resolve) => setTimeout(resolve, 800));
for (let attempt = 0; attempt < 20; attempt += 1) {
  const opened = await js(\`(() => {
    if (document.querySelector('ytd-transcript-segment-renderer, transcript-segment-view-model')) return true;
    const transcript = [...document.querySelectorAll('button[aria-label="Show transcript"]')]
      .find((button) => button.offsetParent !== null);
    if (transcript) transcript.click();
    return Boolean(transcript);
  })()\`);
  if (opened) break;
  await new Promise((resolve) => setTimeout(resolve, 250));
}
let result = null;
for (let attempt = 0; attempt < 40; attempt += 1) {
  result = await js(${JSON.stringify(readPageExpression)});
  if (result.title && result.channelName && result.segments.length > 0) break;
  await new Promise((resolve) => setTimeout(resolve, 250));
}
await cliLog(${JSON.stringify(EGO_RESULT_PREFIX)} + JSON.stringify({ taskId: task.id, result }));
`;
}

function completionProgram(taskId) {
  return `
await useOrCreateTaskSpace(${JSON.stringify(taskId)});
await completeTaskSpace(${JSON.stringify(taskId)}, { keep: false });
`;
}

export async function runEgoBrowser({ canonicalUrl, taskSpaceName, egoCommand = "ego-browser" }) {
  const output = await runEgoProgram(buildEgoCaptureProgram(canonicalUrl, taskSpaceName), { egoCommand });
  const resultLine = output
    .split(/\r?\n/)
    .findLast((line) => line.startsWith(EGO_RESULT_PREFIX));
  if (!resultLine) {
    const diagnostic = oneLine(output).slice(-1000);
    throw new Error(`EGO_BROWSER_OUTPUT_INVALID: result marker missing${diagnostic ? ` (${diagnostic})` : ""}`);
  }

  let payload;
  try {
    payload = JSON.parse(resultLine.slice(EGO_RESULT_PREFIX.length));
  } catch {
    throw new Error("EGO_BROWSER_OUTPUT_INVALID: result JSON is invalid");
  }

  let cleanupWarning = null;
  try {
    await runEgoProgram(completionProgram(payload.taskId), { egoCommand, timeoutMs: 15000 });
  } catch (error) {
    cleanupWarning = oneLine(error.message);
  }

  if (!cleanupWarning) return payload.result;
  return {
    ...payload.result,
    diagnostics: {
      ...(payload.result?.diagnostics ?? {}),
      cleanupWarning
    }
  };
}

export async function collectYouTubeEvidence({
  rootDir = process.cwd(),
  url,
  replace = false,
  capturedAt,
  runBrowser = runEgoBrowser
}) {
  const { videoId, canonicalUrl } = parseYouTubeUrl(url);
  const browserResult = await runBrowser({
    canonicalUrl,
    taskSpaceName: `gym-coach-${videoId}`
  });
  const packet = buildYouTubeEvidencePacket({
    requestedUrl: canonicalUrl,
    browserResult,
    capturedAt
  });

  if (packet.status !== "READY_FOR_EXTRACTION") {
    return {
      status: packet.status,
      relativePath: null,
      segmentCount: 0,
      warnings: packet.warnings,
      diagnostics: browserResult.diagnostics ?? null
    };
  }

  const root = await realpath(rootDir);
  const outputDirectory = join(root, "private-inputs");
  await mkdir(outputDirectory, { recursive: true });
  const confinedDirectory = await realpath(outputDirectory);
  if (!isInside(root, confinedDirectory) || confinedDirectory === root) {
    throw new Error("OUTPUT_PATH_INVALID: private-inputs/ escaped the workspace");
  }

  const filename = `${videoId}--youtube-transcript.json`;
  const outputPath = join(confinedDirectory, filename);
  const relativePath = join("private-inputs", filename);
  const existed = await pathExists(outputPath);
  if (existed && !replace) throw new Error(`EVIDENCE_EXISTS: ${relativePath}`);

  const bytes = stableJsonStringify(packet);
  try {
    await writeFile(outputPath, bytes, { encoding: "utf8", flag: replace ? "w" : "wx" });
  } catch (error) {
    if (!replace && error.code === "EEXIST") {
      throw new Error(`EVIDENCE_EXISTS: ${relativePath}`);
    }
    throw error;
  }
  const savedBytes = await readFile(outputPath, "utf8");
  if (savedBytes !== bytes) throw new Error(`WRITE_VERIFY_FAILED: ${relative(process.cwd(), outputPath)}`);

  return {
    status: packet.status,
    relativePath,
    replaced: existed,
    segmentCount: packet.segments.length,
    bytes: Buffer.byteLength(savedBytes),
    sha256: createHash("sha256").update(savedBytes).digest("hex")
  };
}
