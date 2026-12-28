const workflowName = 'Gym Coach Android CI';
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
const repository = repo => repo?.id === 1341805669 && repo.full_name === 'linhui0813-byte/gym-coach';
const green = entry => entry?.status === 'completed' && entry.conclusion === 'success';

function requireCI(ok, reason) {
  if (!ok) throw new Error(`Android CI: ${reason}`);
}

// The caller authenticates the REST responses and checks freshness and the
// workflow file's bytes independently. Only an app push can pass all steps.
export function verifyCI(run, jobs, b, policy) {
  requireCI(policy.repoId === 1341805669 && positive(policy.workflow) && positive(b.run) &&
    positive(b.attempt) && typeof b.sha === 'string' && /^[a-f0-9]{40}$/.test(b.sha) &&
    b.sha !== '0'.repeat(40), 'invalid policy or batch');
  requireCI(repository(run.repository) && repository(run.head_repository) && run.event === 'push' &&
    run.head_branch === 'main' && run.head_sha === b.sha && run.head_commit?.id === b.sha,
  'wrong repository or push');
  requireCI(run.workflow_id === policy.workflow && run.path === '.github/workflows/gym-coach-android.yml' &&
    run.name === workflowName && run.id === b.run && run.run_attempt === b.attempt && green(run),
  'wrong or unsuccessful workflow run');

  requireCI(Array.isArray(jobs) && jobs.length === 1, 'expected one job');
  const [job] = jobs;
  requireCI(green(job) && positive(job.id) && job.run_id === b.run && job.run_attempt === b.attempt &&
    job.head_sha === b.sha && job.head_branch === 'main' && job.workflow_name === workflowName &&
    job.name === 'Android checks', 'wrong or unsuccessful job');
  requireCI(Array.isArray(job.labels) && job.labels.length === 1 && job.labels[0] === 'ubuntu-24.04' &&
    positive(job.runner_id) && positive(job.runner_group_id) && job.runner_group_name === 'GitHub Actions' &&
    typeof job.runner_name === 'string' && /^GitHub Actions [0-9]+$/.test(job.runner_name), 'wrong runner');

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
