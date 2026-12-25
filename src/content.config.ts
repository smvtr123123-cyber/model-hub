// models/*.yaml 파일 하나가 모델 하나입니다. 이 스키마에 맞춰 YAML을 쓰면 페이지가 자동으로 생깁니다.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const models = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './models' }),
  schema: z.object({
    title: z.string(),
    tagline: z.string(),
    category: z.enum(['base', 'lab', 'code', 'general', 'tax', 'public', 'agent', 'embed', 'security']),
    status: z.enum(['released', 'testing', 'training', 'planned']),
    order: z.number().default(99),
    base_model: z.string(),
    params: z.string(),
    quant: z.string().default('Q4_K_M'),
    size_gb: z.number().optional(),
    min_vram_gb: z.number().optional(),
    license: z.string(),
    // 바로장착에 쓰이는 Ollama 이름. 예) qwen3:4b-instruct, hf.co/<user>/<repo>:Q4_K_M
    ollama: z.string().optional(),
    huggingface: z.string().optional(), // 원본보기: huggingface.co/<이 값>
    installer: z.string().optional(), // 회사 PC 시험용 설치 도우미. public/ 안의 파일 이름
    dataset: z
      .object({
        repo: z.string(), // huggingface.co/datasets/<repo>
        file: z.string().optional(), // 브라우저로 바로 받을 파일 (예: data/train.jsonl)
        license: z.string().optional(),
      })
      .optional(),
    tags: z.array(z.string()).default([]),
    abstract: z.string(),
    roles: z.array(z.string()).default([]), // 이 모델로 연습하는 역할 (ML/AI/Agent)
    eval: z
      .array(z.object({ benchmark: z.string(), base: z.number().optional(), tuned: z.number().optional() }))
      .default([]),
    disclaimer: z.string().optional(),
  }),
});

export const collections = { models };
