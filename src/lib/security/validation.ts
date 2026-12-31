import { STAMP_IDS } from '@/lib/stamps';
import { z } from 'zod';
import { MAX_LETTER_WORDS } from '@/lib/constants/stationery';
import { CITY_MAP } from '@/lib/constants/cities';
import { UNDISCLOSED_ORIGIN_SLUG } from '@/lib/postal/addressing';

export const receivingPolicySchema = z.enum([
  'EVERYONE',
  'REGISTERED_ONLY',
  'CONTACTS_ONLY',
  'PAUSED',
]);

export const nameVisibilitySchema = z.enum(['ONLY_ME', 'CONTACTS', 'EVERYONE']);

const isAllowedAudioPreviewUrl = (val: string): boolean => {
  try {
    const u = new URL(val);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return h.endsWith('.itunes.apple.com') || h.endsWith('.mzstatic.com');
  } catch {
    return false;
  }
};

const isAllowedArtworkUrl = (val: string): boolean => {
  try {
    const u = new URL(val);
    return u.protocol === 'https:' && u.hostname.toLowerCase().endsWith('.mzstatic.com');
  } catch {
    return false;
  }
};

export const attachedMusicTrackSchema = z.object({
  trackId: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(160),
  artist: z.string().trim().min(1).max(160),
  artworkUrl: z.string().url().max(500).refine(isAllowedArtworkUrl, 'Invalid artwork host.'),
  previewUrl: z.string().url().max(500).refine(isAllowedAudioPreviewUrl, 'Invalid audio preview host.'),
  durationMs: z.number().int().min(1000).max(60000).optional(),
});

export const stationerySpecSchema = z.object({
  paper: z.enum([
    'stock-cream',
    'stock-parchment',
    'stock-foreign',
    'stock-botanical',
    'stock-aged',
    'stock-lined',
  ]),
  frame: z.enum(['frame-classic', 'frame-ornate', 'frame-airmail', 'frame-plain']),
  ink: z.enum(['ink-sepia', 'ink-indigo', 'ink-pine', 'ink-charcoal']),
  font: z.enum([
    'font-literary',
    'font-chancery',
    'font-gazette',
    'font-typewriter',
    'font-hand',
    'font-cursive',
    'font-inkpen',
    'font-bn-serif',
    'font-bn-official',
    'font-bn-classic',
    'font-bn-calligraphy',
    'font-bn-nobin',
  ]),
  stamp: z.enum(STAMP_IDS),
  seal: z.enum(['rose', 'compass', 'owl', 'anchor', 'monogram', 'heart']),
  waxColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  postcardVariant: z
    .enum([
      'express-ribbon',
      'airmail-frame',
      'kraft-post',
      'archival-cream',
      'sky-airmail',
      'ribbon-slate',
      'ivory-post',
    ])
    .optional(),
  attachedTrack: attachedMusicTrackSchema.nullable().optional(),
});

const base64Regex = /^[A-Za-z0-9+/]+=*$/;

const cityIdSchema = z
  .string()
  .trim()
  .min(2)
  .max(48)
  .refine((val) => Object.prototype.hasOwnProperty.call(CITY_MAP, val), 'Unknown postal city.');

const baseDispatchFields = {
  clientDispatchId: z.string().uuid(),
  anonymous: z.boolean().default(false),
  senderName: z.string().trim().max(80).optional().default(''),
  senderCity: cityIdSchema,
  guestCouponToken: z.string().trim().min(12).max(128).optional(),
  turnstileToken: z.string().trim().max(2048).optional(),
  honeypot: z.string().max(120).optional(),
  formLoadedAtMs: z.number().int().positive().optional(),
  recipientIdentifier: z.string().trim().min(3).max(160).optional(),
  recipientName: z.string().trim().max(80).optional().default(''),
  recipientCity: cityIdSchema.or(z.literal(UNDISCLOSED_ORIGIN_SLUG)).optional(),
  stationery: stationerySpecSchema,
  replyToLetterId: z.string().uuid().nullable().optional(),
  replyViaCoupon: z.boolean().optional().default(false),
  expressDelivery: z.boolean().optional().default(false),
};

const plaintextDispatchSchema = z.object({
  ...baseDispatchFields,
  encryptionVersion: z.literal(0).optional().default(0),
  salutation: z.string().trim().max(120).optional().default('Dear Correspondent,'),
  body: z
    .string()
    .trim()
    .min(1)
    .max(4000)
    .refine(
      (val) => val.split(/\s+/).filter(Boolean).length <= MAX_LETTER_WORDS,
      `Letters may not exceed ${MAX_LETTER_WORDS} words.`
    ),
  closing: z.string().trim().max(120).optional().default('Yours faithfully,'),
});

const encryptedDispatchSchema = z.object({
  ...baseDispatchFields,
  encryptionVersion: z.literal(1),
  encryptedPayload: z.string().min(16).max(24576).regex(base64Regex, 'Invalid base64 ciphertext'),
  payloadIv: z.string().min(12).max(32).regex(base64Regex, 'Invalid base64 IV'),
  recipientWrappedKey: z.string().min(64).max(1024).regex(base64Regex, 'Invalid wrapped key'),
  senderWrappedKey: z
    .string()
    .min(64)
    .max(1024)
    .regex(base64Regex, 'Invalid sender wrapped key')
    .nullable()
    .optional(),
  wordCount: z.number().int().min(0).max(MAX_LETTER_WORDS).optional().default(0),
});

export const dispatchLetterSchema = z
  .union([encryptedDispatchSchema, plaintextDispatchSchema])
  .superRefine((val, ctx) => {
    if (!val.replyViaCoupon) {
      if (!val.recipientCity || val.recipientCity === UNDISCLOSED_ORIGIN_SLUG) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['recipientCity'],
          message: 'Unknown postal city.',
        });
      }
    }
  });

export const claimHandleSchema = z.object({
  handle: z.string().trim().min(3).max(64),
  turnstileToken: z.string().trim().max(2048).optional(),
});

export const registerUserKeysSchema = z.object({
  publicKeyJwk: z
    .object({
      kty: z.literal('RSA'),
      n: z.string().min(64),
      e: z.string().min(2),
      alg: z.string().optional(),
      ext: z.boolean().optional(),
      key_ops: z.array(z.string()).optional(),
    })
    .passthrough(),
  encryptedPrivateKey: z.string().min(64).max(16384).regex(base64Regex),
  privateKeySalt: z.string().min(16).max(64).regex(base64Regex),
  privateKeyIv: z.string().min(12).max(32).regex(base64Regex),
  keyVersion: z.number().int().positive().max(100).default(1),
  e2eeEnabled: z.boolean().optional(),
});

export const toggleE2eeSchema = z.object({
  e2eeEnabled: z.boolean(),
});

export const versionedMutationSchema = z.object({
  version: z.number().int().positive().optional(),
});

export const archiveLetterSchema = z.object({
  archived: z.boolean(),
  version: z.number().int().positive().optional(),
});

export const updatePreferencesSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    receivingPolicy: receivingPolicySchema.optional(),
    allowAnonymousMail: z.boolean().optional(),
    hideHandle: z.boolean().optional(),
    nameVisibility: nameVisibilitySchema.optional(),
    anonDailyCap: z.number().int().min(0).max(1000).optional(),
    homeCitySlug: cityIdSchema.optional(),
    defaultPaper: stationerySpecSchema.shape.paper.optional(),
    defaultFrame: stationerySpecSchema.shape.frame.optional(),
    defaultInk: stationerySpecSchema.shape.ink.optional(),
    defaultFont: stationerySpecSchema.shape.font.optional(),
    rotatePoBox: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'At least one preference field is required.');

export const blockSenderSchema = z
  .object({
    letterId: z.string().uuid().optional(),
    poBoxCode: z.string().trim().min(5).max(32).optional(),
    reason: z.string().trim().max(160).optional(),
  })
  .refine(
    (data) => Boolean(data.letterId || data.poBoxCode),
    'Either letterId or poBoxCode is required.'
  );

export const unblockSenderSchema = z.object({
  blockId: z.string().uuid(),
});

export const quarantineActionSchema = z.object({
  action: z.enum(['accept', 'reject']),
  blockSender: z.boolean().optional().default(false),
  version: z.number().int().positive(),
});

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export const createSharedLetterSchema = z
  .object({
    clientDispatchId: z.string().uuid(),
    senderName: z.string().trim().max(80).optional().default(''),
    senderCity: cityIdSchema,
    recipientLabel: z
      .string()
      .trim()
      .max(80)
      .refine((val) => !hasControlChars(val), 'Recipient label contains invalid control characters.')
      .optional()
      .default(''),
    accessMode: z.enum(['SINGLE_RECIPIENT', 'PUBLIC']).optional().default('SINGLE_RECIPIENT'),
    unlockAt: z.string().datetime({ offset: true }).nullable().optional(),
    honeypot: z.string().max(120).optional(),
    formLoadedAtMs: z.number().int().positive().optional(),
    turnstileToken: z.string().trim().max(2048).optional(),
    stationery: stationerySpecSchema,
    salutation: z.string().trim().max(120).optional().default('Dear Friend,'),
    body: z
      .string()
      .trim()
      .min(1)
      .max(4000)
      .refine(
        (val) => val.split(/\s+/).filter(Boolean).length <= MAX_LETTER_WORDS,
        `Letters may not exceed ${MAX_LETTER_WORDS} words.`
      ),
    closing: z.string().trim().max(120).optional().default('Yours faithfully,'),
    replyToLetterId: z
      .unknown()
      .optional()
      .refine(
        (val) => val === undefined || val === null,
        'Replies cannot be sent as sealed share links.'
      ),
  })
  .strict();
