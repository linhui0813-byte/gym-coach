const ROUTINE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TARGET_ID = /^[1-9]\d*-[1-9]\d*$/;
const AUTHORIZATION_REF = /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/;

export const CAPTURE_USAGE = "USAGE: npm run media:capture -- --routine <routine-id> --permission-confirmed --authorization-ref <opaque-ref> [--timestamp <block-exercise>=<seconds>] [--replace <block-exercise>]";

function usageError() {
  return new Error(CAPTURE_USAGE);
}

export function parseCaptureArguments(args) {
  if (!Array.isArray(args)) throw usageError();
  let routineId = null;
  let permissionConfirmed = false;
  let authorizationRef = null;
  const overrides = {};
  const replaceTargets = [];

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    const value = args[index + 1];
    if (argument === "--routine" && routineId === null && value) {
      routineId = value;
      index += 1;
    } else if (argument === "--permission-confirmed" && !permissionConfirmed) {
      permissionConfirmed = true;
    } else if (argument === "--authorization-ref" && authorizationRef === null && value) {
      authorizationRef = value;
      index += 1;
    } else if (argument === "--timestamp" && value) {
      const match = /^([1-9]\d*-[1-9]\d*)=(\d+)$/.exec(value);
      if (!match || Object.hasOwn(overrides, match[1])) throw usageError();
      overrides[match[1]] = Number(match[2]);
      index += 1;
    } else if (argument === "--replace" && value) {
      if (!TARGET_ID.test(value) || replaceTargets.includes(value)) throw usageError();
      replaceTargets.push(value);
      index += 1;
    } else {
      throw usageError();
    }
  }

  if (
    !routineId ||
    !ROUTINE_ID.test(routineId) ||
    !permissionConfirmed ||
    !authorizationRef ||
    !AUTHORIZATION_REF.test(authorizationRef)
  ) {
    throw usageError();
  }

  return { routineId, permissionConfirmed, authorizationRef, overrides, replaceTargets };
}
