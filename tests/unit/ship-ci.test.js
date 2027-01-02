import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { verifyActionsCheck, verifyCI } from '../../android/delivery/ci.mjs';

const template = () => parse(readFileSync('android/delivery/ship-ci.yml.in', 'utf8'));
const workflow = 'Gym Coach Android CI';
const jobName = 'Android checks';
const required = [
  'Verify hosted runner', 'Checkout push', 'Set up Node', 'Verify Corretto archive', 'Set up Java',
  'Verify toolchain',
  'Classify push', 'Install dependencies', 'Offline rebuild and disposable APK pair',
  'Tests including Android JVM', 'Build catalog', 'Unit coverage', 'Integration coverage', 'Tool tests'
];

// REST run and /runs/{run_id}/attempts/{attempt_number}/jobs, not check names or CLI projections.
function evidence() {
  const policy = { repoId: 1341805669, workflow: 91827364 };
  const b = { sha: 'a1582193d0dba080d2fe7caaac43b15020a16cc0', run: 19123456789, attempt: 2 };
  const repository = { id: policy.repoId, full_name: 'linhui0813-byte/gym-coach' };
  const success = { status: 'completed', conclusion: 'success' };
  const run = {
    id: b.run, run_attempt: b.attempt, name: workflow, workflow_id: policy.workflow,
    path: '.github/workflows/gym-coach-android.yml', event: 'push', repository,
    head_repository: { ...repository }, head_branch: 'main', head_sha: b.sha, head_commit: { id: b.sha }, ...success
  };
  const names = ['Set up job', ...required, 'Post Set up Java', 'Post Set up Node', 'Post Checkout push', 'Complete job'];
  const job = {
    id: 31234567890, run_id: b.run, run_attempt: b.attempt, name: jobName, workflow_name: workflow,
    head_branch: 'main', head_sha: b.sha, labels: ['ubuntu-24.04'], runner_id: 1000000042,
    runner_name: 'GitHub Actions 1000000042', runner_group_id: 2, runner_group_name: 'GitHub Actions',
    steps: names.map((name, i) => ({ name, number: i + 1, ...success })), ...success
  };
  return { run, job, jobs: [job], b, policy };
}

const check = ({ run, jobs, b, policy }) => verifyCI(run, jobs, b, policy);

// Replay the observed identities. Only the simulated app case has a green APK step.
function hostedEvidence() {
  const e = evidence();
  const { run, job, b, policy } = e;
  policy.workflow = run.workflow_id = 471302786;
  b.run = run.id = job.run_id = 52259185199;
  b.attempt = run.run_attempt = job.run_attempt = 1;
  b.sha = run.head_sha = run.head_commit.id = job.head_sha = 'd64b2e18b7532c735b74897718e1ddfb9b4e5bb4';
  run.check_suite_id = 141304322926;
  Object.assign(job, {
    id: 161608597529, runner_id: 1000001036, runner_name: 'GitHub Actions 1000001036', runner_group_id: 0,
    check_run_url: 'https://api.github.com/repos/linhui0813-byte/gym-coach/check-runs/161608597529'
  });
  e.actions = {
    id: 161608597529, name: 'Android checks', status: 'completed', conclusion: 'success',
    app: { id: 15368, slug: 'github-actions' }, check_suite: { id: 141304322926 }, head_sha: b.sha,
    details_url: 'https://github.com/linhui0813-byte/gym-coach/actions/runs/52259185199/job/161608597529'
  };
  return e;
}

it('accepts hosted group zero for the complete app job and rejects the observed tooling skip', () => {
  const e = hostedEvidence();
  expect(check(e)).toBe(true);
  e.job.steps.find(s => s.name === 'Offline rebuild and disposable APK pair').conclusion = 'skipped';
  expect(() => check(e)).toThrow(/step/);
});

it('restricts group zero to the pinned workflow and requires the exact hosted runner identity', () => {
  const other = evidence();
  other.job.runner_group_id = 0;
  expect(() => check(other)).toThrow();
  for (const patch of [
    ...[1, 2, '0', false, null, undefined, -1].map(runner_group_id => ({ runner_group_id })),
    { runner_group_name: 'Default' }, { runner_group_name: undefined }, { runner_name: 'GitHub Actions 1000001037' },
    { runner_name: 'GitHub Actions 01000001036' }, { runner_id: '1000001036' },
    { runner_id: 0, runner_name: 'GitHub Actions 0' }, { labels: ['ubuntu-latest'] },
    { labels: ['ubuntu-24.04', 'self-hosted'] }
  ]) {
    const e = hostedEvidence();
    Object.assign(e.job, patch);
    expect(() => check(e), Object.keys(patch).join(', ')).toThrow();
  }
});

it('requires the hosted check to succeed before checkout on group zero', () => {
  for (const change of [
    steps => steps.splice(1, 1),
    steps => { steps[1].conclusion = 'skipped'; },
    steps => { [steps[1].name, steps[2].name] = [steps[2].name, steps[1].name]; }
  ]) {
    const e = hostedEvidence();
    change(e.job.steps);
    expect(() => check(e)).toThrow();
  }
});

it('binds the independent GitHub Actions check to the exact run attempt, job and suite', () => {
  const { run, job, actions } = hostedEvidence();
  expect(verifyActionsCheck(run, job, actions)).toBe(true);
  for (const [target, changes] of [
    [run, { id: 9, run_attempt: 2, check_suite_id: 42, head_sha: 'a'.repeat(40) }],
    [job, { id: 9, run_id: 9, run_attempt: 2, head_sha: 'a'.repeat(40), name: 'CI',
      check_run_url: job.check_run_url.replace('gym-coach', 'other') }],
    [actions, { id: 9, name: 'CI', status: 'queued', conclusion: 'skipped', head_sha: 'a'.repeat(40),
      app: null, check_suite: null, details_url: actions.details_url.replace('52259185199', '52259185200') }],
    [actions.app, { id: 1, slug: 'other' }],
    [actions.check_suite, { id: 42 }]
  ]) {
    for (const [field, value] of Object.entries(changes)) {
      const original = target[field];
      target[field] = value;
      expect(() => verifyActionsCheck(run, job, actions), field).toThrow(/Android CI/);
      delete target[field];
      expect(() => verifyActionsCheck(run, job, actions), `missing ${field}`).toThrow(/Android CI/);
      target[field] = original;
    }
  }
});

it('rejects unrelated job links and matching but invalid suite and attempt identities', () => {
  const { run, job, actions } = hostedEvidence();
  expect(() => verifyActionsCheck(run, job, undefined)).toThrow(/Android CI/);
  for (const details_url of [actions.details_url + '/extra', actions.details_url.replace('161608597529', '1'),
    actions.details_url.replace('gym-coach', 'other')]) {
    expect(() => verifyActionsCheck(run, job, { ...actions, details_url })).toThrow(/Android CI/);
  }
  for (const id of [undefined, null, '1', 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => verifyActionsCheck({ ...run, check_suite_id: id }, job,
      { ...actions, check_suite: { id } })).toThrow(/Android CI/);
    expect(() => verifyActionsCheck({ ...run, run_attempt: id }, { ...job, run_attempt: id }, actions))
      .toThrow(/Android CI/);
  }
});

it('binds the exact push, both repositories, workflow file and successful job to the authorized attempt', () => {
  expect(check(evidence())).toBe(true);
  // Actions may omit cache cleanup; GitHub can leave gaps in the numbering.
  const withoutCache = evidence();
  withoutCache.job.steps = withoutCache.job.steps.filter(s => !s.name.startsWith('Post Set up'));
  expect(check(withoutCache)).toBe(true);
  const bad = {
    run: { id: 9, run_attempt: 1, name: 'CI', event: 'workflow_dispatch', workflow_id: 8,
      path: '.github/workflows/other.yml', head_sha: 'b'.repeat(40), head_branch: 'other',
      head_commit: { id: 'c'.repeat(40) }, status: 'queued', conclusion: 'cancelled' },
    job: { id: null, run_id: 9, run_attempt: 1, name: 'build', workflow_name: 'CI', head_branch: 'other',
      head_sha: 'b'.repeat(40), status: 'in_progress', conclusion: 'skipped', labels: ['self-hosted', 'ubuntu-24.04'],
      runner_group_name: 'Default', runner_name: 'office', runner_id: null }
  };
  for (const [part, fields] of Object.entries(bad)) {
    for (const [key, value] of Object.entries(fields)) {
      const e = evidence();
      e[part][key] = value;
      expect(() => check(e), `${part}.${key}`).toThrow();
    }
  }
  for (const repo of ['repository', 'head_repository']) {
    for (const patch of [{ id: 42 }, { full_name: 'other/gym-coach' }]) {
      const e = evidence();
      Object.assign(e.run[repo], patch);
      expect(() => check(e), repo).toThrow();
    }
  }
});

it('rejects matching but invalid identities on both sides of the comparison', () => {
  const e = evidence();
  for (const sha of ['abc', '0'.repeat(40), undefined]) {
    e.run.head_commit.id = e.run.head_sha = e.job.head_sha = e.b.sha = sha;
    expect(() => check(e)).toThrow();
  }
  for (const id of [0, -1, 1.1, '2', undefined, Number.MAX_SAFE_INTEGER + 1]) {
    const a = evidence(), b = evidence(), c = evidence();
    a.job.run_attempt = a.run.run_attempt = a.b.attempt = id;
    b.job.run_id = b.run.id = b.b.run = id;
    c.run.workflow_id = c.policy.workflow = id;
    for (const bad of [a, b, c]) expect(() => check(bad)).toThrow();
  }
  const other = evidence();
  other.run.repository.id = other.run.head_repository.id = other.policy.repoId = 42;
  expect(() => check(other)).toThrow();
});

it('rejects partial, replayed or skipped evidence even with a green summary', () => {
  const e = evidence();
  for (const jobs of [[], [e.job, e.job], { jobs: [e.job] }]) expect(() => check({ ...e, jobs })).toThrow();
  for (const name of required) {
    const missing = evidence();
    missing.job.steps = missing.job.steps.filter(step => step.name !== name);
    expect(() => check(missing), name).toThrow();
  }
  for (const step of e.job.steps) {
    for (const patch of [{ conclusion: 'skipped' }, { conclusion: 'failure' }, { status: 'queued' }]) {
      const changed = evidence();
      Object.assign(changed.job.steps[step.number - 1], patch);
      expect(() => check(changed), step.name).toThrow();
    }
  }
  const duplicate = evidence();
  duplicate.job.steps.push({ ...duplicate.job.steps[1], number: 99 });
  expect(() => check(duplicate)).toThrow();
  e.job.steps.reverse();
  expect(() => check(e)).toThrow();
});

it('keeps main CI read-only, hosted and pinned, with one conditional APK test and no handoff', () => {
  const ci = template();
  expect(ci.name).toBe(workflow);
  expect(ci.on).toEqual({ push: { branches: ['main'] } });
  expect(ci.permissions).toEqual({ contents: 'read' });
  expect(Object.keys(ci.jobs)).toEqual(['checks']);
  const { checks } = ci.jobs;
  expect(checks.name).toBe(jobName);
  expect(checks['runs-on']).toBe('ubuntu-24.04');
  expect(checks.permissions).toBeUndefined();
  expect(checks.if).toContain("github.repository_id == '1341805669'");
  expect(checks.if).toContain("github.repository == 'linhui0813-byte/gym-coach'");
  expect(ci.defaults.run.shell).toBe('bash');
  expect(JSON.stringify(ci)).not.toMatch(/secrets\.|self-hosted|continue-on-error|\badb\b|artifact|\bpublish\b|\bdeploy\b/i);
  const { steps } = checks;
  expect(steps.map(s => s.name)).toEqual(required);
  for (const step of steps.filter(s => s.run)) {
    const syntax = spawnSync('bash', ['--noprofile', '--norc', '-n'], { input: step.run, encoding: 'utf8' });
    expect(syntax.status, `${step.name}: ${syntax.stderr}`).toBe(0);
  }
  expect(steps.filter(s => s.uses).map(s => s.uses)).toEqual([
    'actions/checkout@11d5960a326750d5838078e36cf38b85af677262',
    'actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020',
    'actions/setup-java@cf277c60eb25467037889841efdb72551f06f6c3'
  ]);
  expect(steps[1].with).toEqual({ 'fetch-depth': 0, 'persist-credentials': false });
  const engines = JSON.parse(readFileSync('package.json')).engines;
  expect(steps[2].with['node-version']).toBe(engines.node);
  expect(steps[0].run).toContain('test "$RUNNER_ENVIRONMENT" = github-hosted');
  expect(steps[0].run).toContain('git --no-lazy-fetch');
  expect(steps[3].run).toContain('21.0.13.1.2');
  expect(steps[3].run).toContain('https://apt.corretto.aws/corretto.key');
  expect(steps[3].run).toContain('gpgv --keyring');
  expect(steps[4].with.distribution).toBe('jdkfile');
  expect(steps[4].with.jdkFile).toBe('${{ runner.temp }}/corretto.tar.gz');
  expect(steps[5].run).toContain('Corretto-21.0.13.1.2');
  expect(steps[5].run).toContain('checkTools(process.env)');
  expect(steps[5].run).toContain('platforms;android-35');
  expect(steps[5].run).toContain('build-tools;35.0.0');
  expect(steps[7].run).toMatch(/npm ci .*--ignore-scripts/);
  expect(steps.filter(s => s.if)).toEqual([steps[8]]);
  expect(steps[8].if).toBe("steps.changes.outputs.app == 'true'");
  expect(steps[8].run).toContain('sh android/rebuild.sh');
  expect(steps.filter(s => /(?:rebuild|pair|stage|build)\.sh/.test(s.run))).toEqual([steps[8]]);
  expect(steps.slice(9).map(s => s.run)).toEqual(['npm test', 'npm run build', 'npm run test:unit:coverage',
    'npm run test:integration:coverage', 'npm run test:tools']);
});

it('uses the whole push, not its last commit or a truncated webhook path list, for APK eligibility', () => {
  const classify = template().jobs.checks.steps.find(s => s.id === 'changes');
  expect(classify.env.BEFORE).toBe('${{ github.event.before }}');
  const dir = mkdtempSync(join(tmpdir(), 'ci-diff-'));
  try {
    const diff = (before, after, file) => {
      const output = join(dir, file);
      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', classify.run], { encoding: 'utf8',
        env: { PATH: process.env.PATH, HOME: dir, BEFORE: before, GITHUB_SHA: after, GITHUB_OUTPUT: output } });
      expect(result.status, result.stderr).toBe(0);
      return readFileSync(output, 'utf8').trim();
    };
    // GC15 is app + tests/docs. Adding GC14 to the same push also changes catalog tooling.
    const app = 'a1582193d0dba080d2fe7caaac43b15020a16cc0';
    const base = 'bd1f3e7fbb3bb34ae43774e5e2dbf0a3c3134bd5';
    const catalog = '80ea7bf7dcaeb9a2b42acb14ec94b87d6801ec62';
    expect(diff(catalog, app, 'app')).toBe('app=true');
    expect(diff(base, catalog, 'catalog')).toBe('app=false');
    expect(diff(base, app, 'mixed')).toBe('app=false');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('selects only the current unambiguous push and verifies the separately fetched authenticated check',async()=>{
  const mod=await import('../../android/delivery/controller.mjs');
  const e=hostedEvidence();const {policy,b,run,job,actions}=e;
  const calls=[];
  const replies={
    [`actions/workflows/${policy.workflow}`]:{state:'active',path:run.path,id:policy.workflow},
    [`actions/workflows/${policy.workflow}/runs?event=push&branch=main&head_sha=${b.sha}`]:{total_count:1,workflow_runs:[run]},
    [`actions/runs/${run.id}`]:run,
    [`actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`]:{total_count:1,jobs:[job]},
    [`check-runs/${job.id}`]:actions
  };
  const fetch=path=>{calls.push(path);return structuredClone(replies[path]);};
  const probe=()=>mod.discoverPush?.(fetch,b.sha,policy);
  expect(probe()).toEqual({run:b.run,attempt:b.attempt});expect(calls).toContain(`check-runs/${job.id}`);
  actions.app.id=0;expect(probe).toThrow();actions.app.id=15368;
  const list=Object.values(replies).find(r=>r.workflow_runs);
  list.total_count=2;expect(probe).toThrow();list.total_count=1;
  list.workflow_runs=[{...run,run_attempt:run.run_attempt+1}];expect(probe).toThrow();
  expect(()=>mod.discoverPush(fetch,'../other',policy)).toThrow();
});
