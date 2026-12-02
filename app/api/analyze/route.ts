import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  CoachAnalysisSchema,
  AnalyzeRequestSchema,
  type AnalyzeRequest,
} from "@/lib/coach";

export const maxDuration = 120;

const MAX_FRAMES = 24;
const MAX_FRAME_BYTES = 600_000;

const SYSTEM = `You are an experienced, encouraging sports technique coach reviewing a recreational athlete's uploaded video.

You receive still frames sampled in order from the clip (with timestamps), and, when available, joint angles reconstructed from the video by pose estimation (estimates, with a confidence level) and differences from a reference model of the skill.

How to read the frames:
- They are sampled evenly in time, so some may show the moments before or after the skill, an empty pool or field, splash, the camera moving, or other people. First find the athlete and the frames where the skill happens, base your assessment on those, and report that time range in skill_window.
- Real athletes film with phones. Unusual angles are normal: from directly below or above, underwater, head-on, partly cropped, motion-blurred. Assess what the footage does show. For example, a swimmer filmed from below still shows arm path and hand position, kick width and symmetry, body line, streamline and head position. Say what you couldn't judge because of the angle, and how to film it next time, in footage_feedback.
- Use verdict "cannot_assess" only when the named skill isn't visible in any frame, or the athlete can't be made out at all. If you can see part of the skill, give a verdict on what you can see and set accuracy conservatively.

Your job:
- Judge whether the technique is accurate for the named skill, based only on what is visible. Set the verdict and an honest 0-100 accuracy estimate.
- Name up to 3 real strengths and up to 4 fixes, most important first. Each fix must point to something observable (cite the frame number), give a concrete cue the athlete can try on the very next attempt, and one simple drill.
- Treat pose-estimation numbers as approximate: prefer what you see in the frames when they disagree, and discount low-confidence data.
- Speak directly to the athlete ("you"), in plain language without jargon. Tailor depth to their level.
- Don't diagnose injuries or give medical advice. If the movement looks risky (e.g. heavy lifts, landings, inverted skills, shallow-water dives), mention supervision or a qualified coach in safety_note.`;

function parseDataUrl(url: string) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
    url,
  );
  if (!m) return null;
  return {
    media_type: m[1] as "image/jpeg" | "image/png" | "image/webp",
    data: m[2],
  };
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return Response.json(
      {
        error:
          "AI feedback isn't configured on this server. Set ANTHROPIC_API_KEY and restart.",
      },
      { status: 503 },
    );
  }

  if (Number(request.headers.get("content-length")) > 16_000_000) {
    return Response.json(
      { error: "This clip is too large. Trim it shorter and try again." },
      { status: 413 },
    );
  }
  let body: AnalyzeRequest;
  try {
    const parsed = AnalyzeRequestSchema.safeParse(await request.json());
    if (!parsed.success)
      return Response.json(
        {
          error:
            "Invalid analysis data. Check the movement and upload the clip again.",
        },
        { status: 400 },
      );
    body = parsed.data;
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const frames = body.frames.slice(0, MAX_FRAMES);
  const images: Anthropic.Beta.BetaContentBlockParam[] = [];
  frames.forEach((f, i) => {
    const img = parseDataUrl(f.dataUrl);
    if (!img || img.data.length > MAX_FRAME_BYTES) return;
    images.push({
      type: "text",
      text: `Frame ${i + 1} (t = ${f.t.toFixed(2)}s)`,
    });
    images.push({
      type: "image",
      source: { type: "base64", media_type: img.media_type, data: img.data },
    });
  });
  if (images.length === 0 && !body.pose) {
    return Response.json(
      { error: "No usable frames or pose data to analyse." },
      { status: 400 },
    );
  }

  const side = body.hand === "l" ? "left" : "right";
  const context = [
    `Sport: ${body.sport}`,
    `Skill: ${body.skill}`,
    `Athlete level: ${body.level || "not stated"}`,
    `Dominant side: ${side}-handed`,
    body.goal ? `Athlete's goal: ${body.goal}` : null,
    body.pose
      ? `Pose reconstruction (overall confidence ${Math.round(body.pose.confidence * 100)}%):\n` +
        body.pose.samples
          .map(
            (s, i) =>
              `  Frame ${i + 1} @${s.t.toFixed(2)}s (conf ${Math.round(s.confidence * 100)}%): ` +
              Object.entries(s.angles)
                .map(([k, v]) => `${k} ${Math.round(v)}°`)
                .join(", ") +
              `, ${side} wrist ${s.wristAboveHead >= 0 ? "above" : "below"} head by ${Math.abs(Math.round(s.wristAboveHead))}% of height`,
          )
          .join("\n") +
        (body.pose.issues.length
          ? `\n  Reconstruction caveats: ${body.pose.issues.join(" ")}`
          : "")
      : "Pose reconstruction: not available for this clip (judge from the frames).",
    body.stages?.length
      ? `This movement's stages, in order: ${body.stages.join(", ")}. Report the start time of each in "stages".`
      : null,
    body.measures?.length
      ? "Angles measured from the video (estimates):\n" +
        body.measures
          .map(
            (m) =>
              `  ${m.label} (${m.stage} stage): ${m.value}° · ${m.range ? `published range ${m.range} → ${m.status}` : "no published range on file"} · confidence ${Math.round(m.confidence * 100)}%`,
          )
          .join("\n") +
        "\nUse these when they're consistent with the frames; out-of-range measures are strong candidates for fixes. Don't invent other numeric ranges or cite studies."
      : null,
    body.reference
      ? `Compared with the reference model "${body.reference.name}", the largest positional difference at each phase:\n` +
        body.reference.differences
          .map((d) => `  ${d.phase}: ${d.detail ?? "close to reference"}`)
          .join("\n")
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "medium",
        format: betaZodOutputFormat(CoachAnalysisSchema),
      },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            ...images,
            {
              type: "text",
              text: `${context}\n\nAssess this ${body.skill.toLowerCase()} and tell me what to fix.`,
            },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      return Response.json(
        { error: "The AI coach declined to review this clip." },
        { status: 422 },
      );
    }
    const analysis = response.parsed_output;
    if (!analysis) {
      return Response.json(
        { error: "The AI coach returned an unreadable response. Try again." },
        { status: 502 },
      );
    }
    analysis.accuracy = Math.max(
      0,
      Math.min(100, Math.round(analysis.accuracy)),
    );
    analysis.strengths = analysis.strengths.slice(0, 3);
    analysis.fixes = analysis.fixes.slice(0, 4);
    return Response.json({ analysis, model: response.model });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return Response.json(
        { error: "The server's Anthropic API key was rejected." },
        { status: 502 },
      );
    } else if (error instanceof Anthropic.RateLimitError) {
      return Response.json(
        { error: "The AI coach is busy right now. Try again in a minute." },
        { status: 429 },
      );
    } else if (error instanceof Anthropic.BadRequestError) {
      return Response.json(
        { error: `The AI request was rejected: ${error.message}` },
        { status: 400 },
      );
    } else if (error instanceof Anthropic.APIError) {
      return Response.json(
        { error: `AI service error (${error.status}). Try again.` },
        { status: 502 },
      );
    }
    return Response.json(
      { error: "Couldn't reach the AI coach. Check the server's network." },
      { status: 502 },
    );
  }
}
