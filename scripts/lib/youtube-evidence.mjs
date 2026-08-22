import { canonicalYouTubeUrl } from "./routine-data.mjs";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);

function invalidYouTubeUrl() {
  return new Error("INVALID_YOUTUBE_URL: expected a supported HTTPS YouTube URL with an 11-character video ID");
}

function oneLine(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function parseTimestamp(value) {
  const parts = String(value).trim().split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !/^\d+$/.test(part))) {
    throw new Error(`TRANSCRIPT_TIMESTAMP_INVALID: ${value}`);
  }

  const numbers = parts.map(Number);
  const [hours, minutes, seconds] = numbers.length === 3 ? numbers : [0, ...numbers];
  if (minutes > 59 || seconds > 59) {
    throw new Error(`TRANSCRIPT_TIMESTAMP_INVALID: ${value}`);
  }
  return hours * 3600 + minutes * 60 + seconds;
}

export function parseYouTubeUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw invalidYouTubeUrl();
  }

  if (url.protocol !== "https:" || url.username || url.password) throw invalidYouTubeUrl();

  let videoId = null;
  if (url.hostname === "youtu.be") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length === 1) videoId = parts[0];
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    if (url.pathname === "/watch") {
      videoId = url.searchParams.get("v");
    } else {
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length === 2 && ["shorts", "embed"].includes(parts[0])) videoId = parts[1];
    }
  }

  if (!VIDEO_ID_PATTERN.test(videoId ?? "")) throw invalidYouTubeUrl();
  return { videoId, canonicalUrl: canonicalYouTubeUrl(videoId) };
}

export function buildYouTubeEvidencePacket({ requestedUrl, browserResult, capturedAt }) {
  const requested = parseYouTubeUrl(requestedUrl);
  const observed = parseYouTubeUrl(browserResult?.pageUrl);
  if (requested.videoId !== observed.videoId) {
    throw new Error("SOURCE_IDENTITY_MISMATCH: the browser navigated to a different YouTube video");
  }

  const videoTitle = oneLine(browserResult.title);
  const channelName = oneLine(browserResult.channelName);
  if (!videoTitle || !channelName) {
    throw new Error("SOURCE_METADATA_INCOMPLETE: video title and channel name are required");
  }

  const segments = Array.isArray(browserResult.segments)
    ? browserResult.segments
        .map((segment) => ({
          startSeconds: parseTimestamp(segment.timestamp),
          text: oneLine(segment.text)
        }))
        .filter((segment) => segment.text)
    : [];
  const ready = browserResult.transcriptKind === "youtube-visible" && segments.length > 0;
  const warnings = ready
    ? []
    : ["No official visible transcript was found; routine extraction must not guess."];
  const cleanupWarning = oneLine(browserResult?.diagnostics?.cleanupWarning);
  if (cleanupWarning) {
    warnings.push(`Browser task-space cleanup warning: ${cleanupWarning}`);
  }

  return {
    evidenceVersion: 1,
    status: ready ? "READY_FOR_EXTRACTION" : "NEEDS_TRANSCRIPT",
    capturedAt: capturedAt ?? new Date().toISOString(),
    source: {
      platform: "youtube",
      videoId: requested.videoId,
      url: requested.canonicalUrl,
      videoTitle,
      channelName,
      durationSeconds: Number.isFinite(browserResult.durationSeconds)
        ? Math.round(browserResult.durationSeconds)
        : null,
      transcriptKind: ready ? "youtube-visible" : null
    },
    segments: ready ? segments : [],
    warnings
  };
}

export function readYouTubePageDocument(browserDocument, pageUrl) {
  const readText = (root, selectors) => {
    for (const selector of selectors) {
      const value = root.querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim();
      if (value) return value;
    }
    return "";
  };
  const video = browserDocument.querySelector("video");
  const segmentNodes = [
    ...browserDocument.querySelectorAll(
      "ytd-transcript-segment-renderer, transcript-segment-view-model"
    )
  ];
  const segments = segmentNodes
    .map((node) => ({
      timestamp: readText(node, [
        ".segment-timestamp",
        ".ytwTranscriptSegmentViewModelTimestamp"
      ]),
      text: readText(node, [
        ".segment-text",
        "span[role='text']",
        ".ytAttributedStringHost"
      ])
    }))
    .filter((segment) => segment.timestamp && segment.text);
  const transcriptButtons = [
    ...browserDocument.querySelectorAll('button[aria-label="Show transcript"]')
  ];

  return {
    pageUrl,
    title: readText(browserDocument, [
      "ytd-watch-metadata h1 yt-formatted-string",
      "h1 yt-formatted-string",
      "h1"
    ]),
    channelName: readText(browserDocument, [
      "ytd-watch-metadata ytd-channel-name a",
      "#owner ytd-channel-name a",
      "ytd-channel-name a"
    ]),
    durationSeconds: Number.isFinite(video?.duration) ? video.duration : null,
    transcriptKind: segments.length ? "youtube-visible" : null,
    segments,
    diagnostics: {
      segmentNodeCount: segmentNodes.length,
      transcriptButtonCount: transcriptButtons.length,
      visibleTranscriptButtonCount: transcriptButtons.filter(
        (button) => button.offsetParent !== null
      ).length
    }
  };
}
