const repoName = 'linhui0813-byte/gym-coach';
const hostedWorkflow = 471302786;
const workflowName = 'Gym Coach Android CI';
const jobName = 'Android checks';
const requiredSteps = [
  'Verify hosted runner', 'Checkout push', 'Set up Node', 'Verify Corretto archive',
  'Set up Java', 'Verify toolchain', 'Classify push', 'Install dependencies',
  'Offline rebuild and disposable APK pair', 'Tests including Android JVM',
  'Build catalog', 'Unit coverage', 'Integration coverage', 'Tool tests'
];
// The runner can add setup, teardown and action cleanup records. In particular,
// post steps need not be numbered consecutively with the workflow's steps.
const order = ['Set up job', ...requiredSteps, 'Post Set up Java', 'Post Set up Node',
  'Post Checkout push', 'Complete job'];

const positive = n => Number.isSafeInteger(n) && n > 0;
const commit = sha => typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha) && sha !== '0'.repeat(40);
const repository = repo => repo?.id === 1341805669 && repo.full_name === repoName;
const green = entry => entry?.status === 'completed' && entry.conclusion === 'success';
const matchesJob = (run, job) => green(job) && positive(job.id) && job.name === jobName &&
  job.run_id === run.id && job.run_attempt === run.run_attempt && job.head_sha === run.head_sha;

function requireCI(ok, reason) {
  if (!ok) throw new Error(`Android CI: ${reason}`);
}

// Pair the attempt-specific job with the independently fetched check run.
// Compare both URLs to fixed origins and paths without following either link.
export function verifyActionsCheck(run, job, check) {
  requireCI(green(run) && positive(run.id) && positive(run.run_attempt) && commit(run.head_sha) &&
    matchesJob(run, job), 'wrong run attempt or job');
  requireCI(job.check_run_url === `https://api.github.com/repos/${repoName}/check-runs/${job.id}`,
    'wrong job check URL');
  requireCI(green(check) && check.app?.id === 15368 && check.app.slug === 'github-actions',
    'missing or unsuccessful GitHub Actions check');
  requireCI(positive(run.check_suite_id) && check.check_suite?.id === run.check_suite_id &&
    check.id === job.id && check.name === job.name && check.head_sha === run.head_sha &&
    check.details_url === `https://github.com/${repoName}/actions/runs/${run.id}/job/${job.id}`,
    'unrelated check run or suite');
  return true;
}

// The caller authenticates the REST responses and checks freshness and the
// workflow file's bytes independently. Only an app push can pass all steps.
export function verifyCI(run, jobs, b, policy) {
  requireCI(policy.repoId === 1341805669 && positive(policy.workflow) && positive(b.run) &&
    positive(b.attempt) && commit(b.sha), 'invalid policy or batch');
  requireCI(repository(run.repository) && repository(run.head_repository) && run.event === 'push' &&
    run.head_branch === 'main' && run.head_sha === b.sha && run.head_commit?.id === b.sha,
  'wrong repository or push');
  requireCI(run.workflow_id === policy.workflow && run.path === '.github/workflows/gym-coach-android.yml' &&
    run.name === workflowName && run.id === b.run && run.run_attempt === b.attempt && green(run),
  'wrong or unsuccessful workflow run');

  requireCI(Array.isArray(jobs) && jobs.length === 1, 'expected one job');
  const [job] = jobs;
  requireCI(matchesJob(run, job) && job.head_branch === 'main' && job.workflow_name === workflowName,
    'wrong or unsuccessful job');
  const expectedGroup = run.workflow_id === hostedWorkflow ? job.runner_group_id === 0 : positive(job.runner_group_id);
  requireCI(Array.isArray(job.labels) && job.labels.length === 1 && job.labels[0] === 'ubuntu-24.04' &&
    expectedGroup && job.runner_group_name === 'GitHub Actions' && positive(job.runner_id) &&
    job.runner_name === `GitHub Actions ${job.runner_id}`, 'wrong runner');

  requireCI(Array.isArray(job.steps), 'missing steps');
  let previous = -1, number = 0;
  for (const step of job.steps) {
    requireCI(green(step), 'incomplete or unsuccessful step');
    const index = order.indexOf(step.name);
    requireCI(index > previous && positive(step.number) && step.number > number, 'unexpected step or order');
    previous = index;
    number = step.number;
  }
  for (const name of requiredSteps) {
    requireCI(job.steps.some(step => step.name === name), `missing ${name}`);
  }
  return true;
}
