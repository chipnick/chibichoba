import { z } from "zod";
const vector = z.tuple([
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
]);
const safeUrl = z
  .string()
  .regex(/^\/components\/[a-z0-9-]+\.(glb|meshbin|webp)$/);
const sha = z.string().regex(/^[a-f0-9]{64}$/);
export const componentSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  category: z.enum([
    "Head",
    "Face",
    "Hair",
    "Clothing",
    "Body",
    "Bottoms",
    "Shoes",
    "Accessories",
    "Base",
  ]),
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  thumbnail: z.union([safeUrl, z.literal("live")]),
  preview: z.object({ url: safeUrl, sha256: sha }),
  production: z.object({
    url: safeUrl,
    sha256: sha,
    format: z.literal("chibi-mesh-v1"),
    validated: z.boolean(),
    report: z.object({
      triangles: z.number(),
      components: z.number(),
      volume: z.number(),
    }),
  }),
  attachment: z.object({
    socket: z.enum([
      "HEAD_SOCKET",
      "NECK_SOCKET",
      "HAIR_SOCKET",
      "WAIST_SOCKET",
      "BASE_SOCKET",
    ]),
    position: vector,
    rotation: vector,
  }),
  compatibility: z.object({
    headScalable: z.boolean(),
    referenceHead: z.object({
      width: z.number().positive(),
      height: z.number().positive(),
      depth: z.number().positive(),
    }),
    referenceBody: z.object({
      height: z.number().positive(),
      shoulderWidth: z.number().positive(),
      torsoWidth: z.number().positive(),
      armLength: z.number().positive(),
    }),
    selector: z.string(),
    conflicts: z.array(z.string()).default([]),
  }),
  materials: z.array(
    z.object({
      slot: z.string(),
      name: z.string(),
      colors: z.array(z.string().regex(/^#[a-fA-F0-9]{6}$/)).min(1),
    }),
  ),
  attachmentPoints: z.record(z.string(), vector).default({}),
  source: z.object({
    kind: z.enum(["authored", "imported"]),
    description: z.string(),
  }),
  preset: z
    .object({ id: z.string(), name: z.string(), description: z.string() })
    .optional(),
});
export type ComponentCategory =
  | "Head"
  | "Face"
  | "Hair"
  | "Clothing"
  | "Body"
  | "Bottoms"
  | "Shoes"
  | "Accessories"
  | "Base";
export type ComponentAsset = z.infer<typeof componentSchema>;
