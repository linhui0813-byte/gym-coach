// A null end is a point recorded at whole-second precision, not an open range.
export function captureTimestampMatchesEvidence(seconds, startSeconds, endSeconds) {
  if (!Number.isInteger(startSeconds) || startSeconds < 0 ||
      typeof seconds !== "number" || !Number.isFinite(seconds)) return false;
  if (endSeconds === null) return seconds >= startSeconds && seconds < startSeconds + 1;
  return Number.isInteger(endSeconds) && endSeconds >= startSeconds &&
    seconds >= startSeconds && seconds <= endSeconds;
}

// The player letterboxes the full source into the capture viewport. A native
// frame need only cover the fitted video rectangle, never the surrounding bars.
export function nativeFrameFitsWithoutUpscale(width, height, viewportWidth, viewportHeight) {
  return [width, height, viewportWidth, viewportHeight].every(value => Number.isInteger(value) && value > 0)
    && Math.min(viewportWidth / width, viewportHeight / height) <= 1;
}
