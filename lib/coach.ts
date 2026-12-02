import { z } from "zod";

/** Structured feedback returned by the AI coach (validated server-side). */
export const CoachAnalysisSchema = z.object({
  verdict: z.enum([
    "accurate",
    "mostly_accurate",
    "needs_work",
    "cannot_assess",
  ]),
  accuracy: z
    .number()
    .int()
    .describe(
      "0-100 estimate of how closely the technique matches sound form for this skill",
    ),
  headline: z.string().describe("One short sentence verdict, plain language"),
  summary: z
    .string()
    .describe("2-4 sentences explaining the overall assessment"),
  strengths: z
    .array(z.string())
    .describe("Up to 3 things the athlete is doing well"),
  fixes: z
    .array(
      z.object({
        priority: z.enum(["high", "medium", "low"]),
        title: z
          .string()
          .describe("Short name of the fix, e.g. 'Raise the hitting elbow'"),
        observed: z
          .string()
          .describe("What is visible in the frames/data that shows the issue"),
        why: z
          .string()
          .describe("Why it matters for performance or efficiency"),
        how_to_fix: z
          .string()
          .describe("Concrete cue the athlete can apply on the next attempt"),
        drill: z.string().describe("One simple drill to practise the fix"),
        frame: z
          .number()
          .int()
          .nullable()
          .describe("1-based index of the most relevant frame, or null"),
      }),
    )
    .describe("Up to 4 fixes, most important first"),
  skill_window: z
    .object({ start: z.number(), end: z.number() })
    .nullable()
    .describe(
      "Seconds (using the frame timestamps) where the skill is visible, or null if it isn't visible",
    ),
  stages: z
    .array(z.object({ name: z.string(), t: z.number() }))
    .describe(
      "Start time in seconds (frame timestamps) of each stage named in the request, in order; empty if the skill isn't visible",
    ),
  footage_feedback: z
    .string()
    .describe(
      "How to film better next time, or empty string if the footage was fine",
    ),
  safety_note: z
    .string()
    .describe("Brief safety caveat relevant to this skill, or empty string"),
});

export type CoachAnalysis = z.infer<typeof CoachAnalysisSchema>;

export type PoseSample = {
  t: number;
  confidence: number;
  angles: Record<string, number>;
  /** Hitting/dominant wrist height relative to the head, in % of body height (positive = above). */
  wristAboveHead: number;
};

export type AnalyzeRequest = {
  sport: string;
  skill: string;
  level?: string;
  hand: "r" | "l";
  goal?: string;
  frames: { t: number; dataUrl: string }[];
  pose: { confidence: number; issues: string[]; samples: PoseSample[] } | null;
  reference: {
    name: string;
    differences: { phase: string; detail: string | null }[];
  } | null;
  /** Stage names of this movement's model, in order. */
  stages?: string[];
  /** Angles already measured from the video, with published ranges where we have them. */
  measures?: {
    label: string;
    stage: string;
    value: number;
    range: string | null;
    status: string;
    confidence: number;
  }[];
};

export const VERDICT_LABEL: Record<CoachAnalysis["verdict"], string> = {
  accurate: "Accurate",
  mostly_accurate: "Mostly accurate",
  needs_work: "Needs work",
  cannot_assess: "Can't assess",
};

const shortText = z.string().max(200);
export const AnalyzeRequestSchema: z.ZodType<AnalyzeRequest> = z.object({
  sport: shortText.min(1),
  skill: shortText.min(1),
  hand: z.enum(["r", "l"]),
  level: shortText.optional(),
  goal: z.string().max(1000).optional(),
  frames: z
    .array(
      z.object({
        t: z.number().min(0).max(3600),
        dataUrl: z.string().max(600_000),
      }),
    )
    .max(24),
  pose: z
    .object({
      confidence: z.number().min(0).max(1),
      issues: z.array(z.string().max(2000)).max(100),
      samples: z
        .array(
          z.object({
            t: z.number().min(0),
            confidence: z.number().min(0).max(1),
            angles: z.record(z.string().max(100), z.number()),
            wristAboveHead: z.number(),
          }),
        )
        .max(100),
    })
    .nullable(),
  reference: z
    .object({
      name: shortText,
      differences: z
        .array(
          z.object({
            phase: shortText,
            detail: z.string().max(2000).nullable(),
          }),
        )
        .max(100),
    })
    .nullable(),
  stages: z.array(shortText).max(30).optional(),
  measures: z
    .array(
      z.object({
        label: shortText,
        stage: shortText,
        value: z.number(),
        range: shortText.nullable(),
        status: shortText,
        confidence: z.number().min(0).max(1),
      }),
    )
    .max(100)
    .optional(),
});
