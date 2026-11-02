import { createHash } from 'node:crypto';
import { stableJsonStringify } from './routine-data.mjs';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const canonical = x => Array.isArray(x) ? x.map(canonical) : x && typeof x === 'object'
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, canonical(x[k])])) : x;
const equal = (a, b) => stableJsonStringify(a) === stableJsonStringify(b);
const empty = x => Array.isArray(x) && x.length === 0;
const fail = () => { throw new Error('ILLUSTRATION_REVIEW_PROOF_INVALID'); };

// Read-only verification of the spike's already completed content review.
// This does not invoke a provider or turn an advisory opinion into approval.
export function verifyReviewedIllustration({ record, bytes, job, answer, stream }) {
  const run = record?.run, attempt = run?.attempts?.at(-1), review = attempt?.roundTwoReview;
  if (run?.status !== 'candidate_accepted' || hash(JSON.stringify(canonical(run.context))) !== run.inputSha256 ||
      run.context.entry.sourceKey !== record.id || !review || review.policyId !== 'hui-overall-movement-v2' ||
      review.inputSha256 !== run.inputSha256 || attempt.inputSha256 !== run.inputSha256 ||
      review.imageSha256 !== hash(bytes) || attempt.imageSha256 !== review.imageSha256 ||
      !Number.isFinite(review.score) || review.score <= 80 || review.score > 100 ||
      [review.movement, review.highlights].some(j => j?.status !== 'correct' || !Array.isArray(j.evidenceIds) || !j.evidenceIds.length || j.evidenceIds.some(id => !run.context.evidence.sources.some(s => s.id === id)))) fail();
  if (job?.status !== 'completed' || job.toolBoundaryVerified !== true || !empty(job.toolCalls) || !empty(job.advertisedTools) ||
      !['projectInstructions', 'hooks', 'skills', 'plugins', 'mcpServers'].every(k => job.preflight?.[k] === 0) ||
      !job.images?.some(i => i.sha256 === review.imageSha256) || !equal(review, answer)) fail();
  const events = stream.trim().split('\n').map(line => JSON.parse(line));
  const init = events[0], result = events.filter(e => e.type === 'result');
  if (init?.type !== 'system' || init.subtype !== 'init' || !empty(init.tools) || !empty(init.skills) || !empty(init.mcp_servers) ||
      events.some(e => e.type === 'tool_use' || e.type === 'tool_result' || e.message?.content?.some(c => ['tool_use', 'tool_result'].includes(c.type))) ||
      result.length !== 1 || result[0].subtype !== 'success' || result[0].is_error !== false || !equal(JSON.parse(result[0].result), answer)) fail();
  return review;
}
