const USAGE = "SOURCE_APPROVAL_USAGE: exactly --url and --evidence-ref are required";

export function parseSourceApprovalArguments(argv) {
  if (argv.includes("--replace")) {
    throw new Error("SOURCE_APPROVAL_REPLACEMENT_FORBIDDEN: replacement is not supported");
  }
  if (["--approved-by", "--approved-at", "--allow-multiple-routines"].some((flag) => argv.includes(flag))) {
    throw new Error("SOURCE_APPROVAL_AUTHORITY_FORBIDDEN: approver, date, and multiplicity are derived internally");
  }
  if (argv.length !== 4) throw new Error(USAGE);

  const values = new Map();
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!["--url", "--evidence-ref"].includes(flag) || !value || value.startsWith("--") || values.has(flag)) {
      throw new Error(USAGE);
    }
    values.set(flag, value);
  }
  if (values.size !== 2) throw new Error(USAGE);
  return {
    url: values.get("--url"),
    evidenceRef: values.get("--evidence-ref")
  };
}
