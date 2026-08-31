const TARGET = /^[1-9]\d*-[1-9]\d*$/;
const AUTHORIZATION_REF = /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/;

export const HUI_MEDIA_REPLACEMENT_USAGE =
  "USAGE: npm run media:replace-supplied -- --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json --authorization-ref <opaque-ref> --replace <block-exercise>=<png-path> [--replace ...]";

function usageError() {
  return new Error(HUI_MEDIA_REPLACEMENT_USAGE);
}

export function parseHuiMediaReplacementArguments(args) {
  if (!Array.isArray(args)) throw usageError();
  let manifestPath = null;
  let authorizationRef = null;
  const replacements = [];
  const targets = new Set();
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    const value = args[index + 1];
    if (argument === "--manifest" && manifestPath === null && value && !value.startsWith("--")) {
      manifestPath = value;
      index += 1;
    } else if (
      argument === "--authorization-ref" &&
      authorizationRef === null &&
      value &&
      !value.startsWith("--")
    ) {
      authorizationRef = value;
      index += 1;
    } else if (argument === "--replace" && value && !value.startsWith("--")) {
      const equals = value.indexOf("=");
      const target = equals > 0 ? value.slice(0, equals) : "";
      const sourcePath = equals > 0 ? value.slice(equals + 1) : "";
      if (!TARGET.test(target) || !sourcePath || targets.has(target)) throw usageError();
      targets.add(target);
      replacements.push({ target, sourcePath });
      index += 1;
    } else {
      throw usageError();
    }
  }
  if (
    !manifestPath ||
    !AUTHORIZATION_REF.test(String(authorizationRef)) ||
    replacements.length < 1
  ) {
    throw usageError();
  }
  return { manifestPath, authorizationRef, replacements };
}
