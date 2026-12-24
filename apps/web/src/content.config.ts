import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const blog = defineCollection({
  // The glob loader uses explicit frontmatter slugs for articles in nested directories.
  loader: glob({ base: "./src/content/blog", pattern: "**/*.{md,mdx}" }),
  schema: z.object({
    title: z.string(),
    draft: z.boolean().default(false),
    date: z.coerce.date(),
    description: z.string().optional(),
    hero: z.object({
      kind: z.literal("byte-order"),
      titleLines: z.tuple([z.string(), z.string()]),
      eyebrow: z.string(),
      deck: z.string(),
      emphasis: z.string(),
      summary: z.string(),
      status: z.string().optional(),
    }).optional(),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = { blog };
