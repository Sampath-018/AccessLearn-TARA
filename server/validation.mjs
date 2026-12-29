import { z } from 'zod'
import { defaultPreferences, choices, switches } from '../shared/preferences.mjs'
export const uuid = z.string().uuid()
export const userSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((x) => x.toLowerCase()),
    password: z.string().min(12).max(128),
  })
  .strict()
export const loginSchema = userSchema.pick({ email: true, password: true }).extend({password:z.string().min(1).max(128)})
export const preferenceSchema = z
  .object({
    ...Object.fromEntries(
      Object.entries(choices).map(([key, values]) => [
        key,
        z.union(values.map((value) => z.literal(value))).default(defaultPreferences[key]),
      ])
    ),
    ...Object.fromEntries(switches.map((key) => [key, z.boolean().default(false)])),
    darkMode: z.boolean().default(false),
    fontScale: z.number().min(1).max(2),
    highContrast: z.boolean(),
    reducedMotion: z.boolean(),
    enhancedFocus: z.boolean(),
    lineSpacing: z.number().min(1.5).max(2.2),
    letterSpacing: z.number().min(0).max(0.12),
    captionsEnabled: z.boolean(),
  })
  .strict()
export { defaultPreferences }
const optionalMedia = z
  .string()
  .max(1000)
  .refine(
    (s) => !s || /^\/media\/[A-Za-z0-9/_-]+\.(mp4|webm|vtt)$/.test(s) || /^https:\/\/[^\s]+$/.test(s),
    'Use a HTTPS media URL or /media/file.mp4, .webm or .vtt.'
  )
export const lessonSchema = z.object({
  title: z.string().trim().min(2).max(160),
  content: z.string().min(10).max(40000),
  transcript: z.string().max(40000).default(''),
  video_url: optionalMedia.default(''),
  captions_url: optionalMedia.default(''),
  position: z.number().int().min(1).max(500),
})
export const quizSchema = z.object({
  title: z.string().trim().min(2).max(160),
  pass_percent: z.number().int().min(0).max(100),
  questions: z
    .array(
      z.object({
        prompt: z.string().trim().min(3).max(2000),
        options: z
          .array(z.object({ text: z.string().trim().min(1).max(1000), is_correct: z.boolean() }))
          .min(2)
          .max(6)
          .refine(
            (a) => a.filter((o) => o.is_correct).length === 1,
            'Select exactly one correct option.'
          ),
      })
    )
    .min(1)
    .max(30),
})
export const courseSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().min(10).max(3000),
    level: z.enum(['Beginner', 'Intermediate', 'Advanced']),
    published: z.boolean(),
  })
  .strict()
export const moduleSchema = z
  .object({ title: z.string().trim().min(2).max(160), position: z.number().int().min(1).max(500) })
  .strict()
