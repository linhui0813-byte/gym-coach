import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import {
  buildYouTubeEvidencePacket,
  parseYouTubeUrl,
  readYouTubePageDocument
} from "../../scripts/lib/youtube-evidence.mjs";

const VIDEO_ID = "mzLUHqZ6YFE";
const CANONICAL_URL = `https://www.youtube.com/watch?v=${VIDEO_ID}`;

describe("YouTube evidence collector", () => {
  it.each([
    CANONICAL_URL,
    `https://youtu.be/${VIDEO_ID}?si=tracking`,
    `https://m.youtube.com/watch?v=${VIDEO_ID}&feature=share`,
    `https://www.youtube.com/shorts/${VIDEO_ID}`
  ])("canonicalizes supported YouTube URLs: %s", (url) => {
    expect(parseYouTubeUrl(url)).toEqual({
      videoId: VIDEO_ID,
      canonicalUrl: CANONICAL_URL
    });
  });

  it.each([
    "http://www.youtube.com/watch?v=mzLUHqZ6YFE",
    "https://example.com/watch?v=mzLUHqZ6YFE",
    "https://www.youtube.com/watch?v=too-short",
    "https://user:pass@www.youtube.com/watch?v=mzLUHqZ6YFE"
  ])("rejects unsafe or invalid source URLs: %s", (url) => {
    expect(() => parseYouTubeUrl(url)).toThrow("INVALID_YOUTUBE_URL");
  });

  it("builds timestamped private evidence from the official visible transcript", () => {
    const packet = buildYouTubeEvidencePacket({
      requestedUrl: CANONICAL_URL,
      capturedAt: "2026-08-21T12:00:00.000Z",
      browserResult: {
        pageUrl: `${CANONICAL_URL}&t=30s`,
        title: "  Big   Back Day  ",
        channelName: " Keone prodigy ",
        durationSeconds: 1737.4,
        transcriptKind: "youtube-visible",
        segments: [
          { timestamp: "1:02", text: "  First   exercise. " },
          { timestamp: "1:10:03", text: "Second exercise." }
        ]
      }
    });

    expect(packet).toMatchObject({
      evidenceVersion: 1,
      status: "READY_FOR_EXTRACTION",
      capturedAt: "2026-08-21T12:00:00.000Z",
      source: {
        platform: "youtube",
        videoId: VIDEO_ID,
        url: CANONICAL_URL,
        videoTitle: "Big Back Day",
        channelName: "Keone prodigy",
        durationSeconds: 1737,
        transcriptKind: "youtube-visible"
      },
      segments: [
        { startSeconds: 62, text: "First exercise." },
        { startSeconds: 4203, text: "Second exercise." }
      ],
      warnings: []
    });
  });

  it("preserves a browser task-space cleanup warning in the evidence packet", () => {
    const packet = buildYouTubeEvidencePacket({
      requestedUrl: CANONICAL_URL,
      capturedAt: "2026-08-21T12:00:00.000Z",
      browserResult: {
        pageUrl: CANONICAL_URL,
        title: "Big Back Day",
        channelName: "Keone prodigy",
        durationSeconds: 1737,
        transcriptKind: "youtube-visible",
        segments: [{ timestamp: "0:10", text: "First exercise." }],
        diagnostics: {
          cleanupWarning: "EGO_BROWSER_FAILED: cleanup unavailable"
        }
      }
    });

    expect(packet.status).toBe("READY_FOR_EXTRACTION");
    expect(packet.warnings).toContain(
      "Browser task-space cleanup warning: EGO_BROWSER_FAILED: cleanup unavailable"
    );
  });

  it("returns NEEDS_TRANSCRIPT instead of inventing routine evidence", () => {
    const packet = buildYouTubeEvidencePacket({
      requestedUrl: CANONICAL_URL,
      capturedAt: "2026-08-21T12:00:00.000Z",
      browserResult: {
        pageUrl: CANONICAL_URL,
        title: "Big Back Day",
        channelName: "Keone prodigy",
        durationSeconds: 1737,
        transcriptKind: null,
        segments: []
      }
    });

    expect(packet.status).toBe("NEEDS_TRANSCRIPT");
    expect(packet.segments).toEqual([]);
    expect(packet.warnings).toContain(
      "No official visible transcript was found; routine extraction must not guess."
    );
  });

  it("rejects browser results that navigated to a different video", () => {
    expect(() => buildYouTubeEvidencePacket({
      requestedUrl: CANONICAL_URL,
      capturedAt: "2026-08-21T12:00:00.000Z",
      browserResult: {
        pageUrl: "https://www.youtube.com/watch?v=a1B2c3D4e5F",
        title: "Wrong video",
        channelName: "Wrong channel",
        durationSeconds: 100,
        transcriptKind: "youtube-visible",
        segments: [{ timestamp: "0:01", text: "Wrong source" }]
      }
    })).toThrow("SOURCE_IDENTITY_MISMATCH");
  });

  it("reads transcript segments from YouTube's current visible transcript markup", () => {
    const dom = new JSDOM(`
      <h1><yt-formatted-string>Big Back Day</yt-formatted-string></h1>
      <ytd-channel-name><a>Keone prodigy</a></ytd-channel-name>
      <transcript-segment-view-model>
        <div class="ytwTranscriptSegmentViewModelTimestamp">17:03</div>
        <span role="text"> One   exercise cue. </span>
      </transcript-segment-view-model>
    `);

    expect(readYouTubePageDocument(dom.window.document, CANONICAL_URL)).toMatchObject({
      pageUrl: CANONICAL_URL,
      title: "Big Back Day",
      channelName: "Keone prodigy",
      transcriptKind: "youtube-visible",
      segments: [{ timestamp: "17:03", text: "One exercise cue." }]
    });
  });

});
