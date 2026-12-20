import { spawnSync } from "node:child_process";
import { accessSync, constants, readFileSync, statSync } from "node:fs";
import { delimiter, join } from "node:path";

function available(path, mode) {
  try {
    accessSync(path, mode);
    const file = statSync(path);
    return file.isFile() && file.size > 0;
  } catch {
    return false;
  }
}

function version(env, command, label, expected, pattern) {
  const { status, stdout } = spawnSync(command, ["--version"], {
    env, cwd: env.HOME, encoding: "utf8", timeout: 10_000
  });
  if (status !== 0 || stdout.trim().match(pattern)?.[1] !== expected) {
    throw new Error(`Use ${label} ${expected} for the offline build.`);
  }
}

function metadata(directory, label, expected) {
  let properties;
  try {
    const text = readFileSync(join(directory, "source.properties"), "utf8");
    properties = text.split(/\r?\n/).map(line => line.trim().replace(/\s*=\s*/, "="));
  } catch {
    throw new Error(`Check ANDROID_HOME for ${label} and its source.properties.`);
  }
  for (const [key, value] of Object.entries(expected)) {
    const fields = properties.filter(line => line.startsWith(key + "="));
    if (fields.length !== 1 || fields[0] !== key + "=" + value) {
      throw new Error(`Set ANDROID_HOME to an SDK with ${label}.`);
    }
  }
}

export function checkTools(env) {
  const node = "22.20.0";
  if (process.versions.node !== node) throw new Error(`Run the offline build with Node.js ${node}.`);
  const jdk = join(env.JAVA_HOME, "bin");
  for (const name of ["java", "javac", "jar", "keytool"]) {
    if (!available(join(jdk, name), constants.X_OK)) throw new Error(`Check JAVA_HOME/bin/${name} is executable.`);
  }

  const paths = env.PATH.split(delimiter).filter(Boolean);
  const utilities = "sh basename dirname expr readlink ls mktemp mkdir rm mv cp cmp env cut grep zip unzip shasum";
  for (const name of utilities.split(" ")) {
    if (!paths.some(dir => available(join(dir, name), constants.X_OK))) {
      throw new Error(`Add the required executable ${name} to PATH.`);
    }
  }

  const platform = join(env.ANDROID_HOME, "platforms/android-35");
  const tools = join(env.ANDROID_HOME, "build-tools/35.0.0");
  metadata(platform, "Android platform 35 revision 2", { "AndroidVersion.ApiLevel": "35", "Pkg.Revision": "2" });
  metadata(tools, "Build Tools 35.0.0", { "Pkg.Revision": "35.0.0" });
  for (const name of ["aapt2", "d8", "zipalign", "apksigner"]) {
    if (!available(join(tools, name), constants.X_OK)) throw new Error(`Check Build Tools 35.0.0 for executable ${name}.`);
  }
  for (const name of ["android.jar", "core-lambda-stubs.jar", "lib/d8.jar", "lib/apksigner.jar"]) {
    const directory = name === "android.jar" ? platform : tools;
    if (!available(join(directory, name), constants.R_OK)) throw new Error(`Check ANDROID_HOME for readable ${name}.`);
  }

  const release = "21.0.13.1";
  version(env, "node", "Node.js on PATH", node, /^v(\S+)$/);
  version(env, "npm", "npm on PATH", "10.9.3", /^(\S+)$/);
  version(env, join(jdk, "java"), "JAVA_HOME/bin/java", release, /^(?:openjdk|java) (\S+)/);
  version(env, join(jdk, "javac"), "JAVA_HOME/bin/javac", release, /^javac (\S+)$/);
}
