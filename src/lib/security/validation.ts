import { z } from 'zod';
import { MAX_LETTER_WORDS } from '@/lib/constants/stationery';

export const stationerySpecSchema = z.object({
  paper: z.enum(['stock-cream', 'stock-parchment', 'stock-foreign', 'stock-botanical']),
  frame: z.enum(['frame-classic', 'frame-ornate', 'frame-airmail', 'frame-plain']),
  ink: z.enum(['ink-sepia', 'ink-indigo', 'ink-pine', 'ink-charcoal']),
  font: z.enum(['font-literary', 'font-hand', 'font-typewriter']),
  stamp: z.enum(['bengal', 'packet', 'rail', 'imperial']),
  seal: z.enum(['rose', 'compass', 'owl', 'anchor', 'monogram']),
  waxColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

export const dispatchLetterSchema = z.object({
  clientDispatchId: z.string().uuid(),
  anonymous: z.boolean().default(false),
  senderName: z.string().trim().min(1).max(80),
  senderCity: z.string().trim().min(2).max(48),
  recipientIdentifier: z.string().trim().min(3).max(160).optional(), // PO Box code or email for anonymous/direct delivery
  recipientName: z.string().trim().min(1).max(80),
  recipientCity: z.string().trim().min(2).max(48),
  salutation: z.string().trim().min(1).max(120),
  body: z
    .string()
    .trim()
    .min(1)
    .max(4000)
    .refine(
      (val) => val.split(/\s+/).filter(Boolean).length <= MAX_LETTER_WORDS,
      `Letters may not exceed ${MAX_LETTER_WORDS} words.`
    ),
  closing: z.string().trim().min(1).max(120),
  stationery: stationerySpecSchema,
  replyToLetterId: z.string().uuid().nullable().optional(),
});

export const versionedMutationSchema = z.object({
  version: z.number().int().positive(),
});
