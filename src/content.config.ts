import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

/**
 * 预留给后续写 Markdown 博客文章的 Astro Content Collection：
 * 日后只要在 src/content/blog/ 下放 .md 文件，就能带完整类型提示直接渲染！
 */
const blog = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string().optional(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog };
