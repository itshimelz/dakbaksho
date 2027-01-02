import { NextRequest, NextResponse } from 'next/server';
import { streamText } from 'ai';
import { google } from '@ai-sdk/google';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import { CACHE_CONTROL, readJsonBody, withCacheControl } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

const GLOBAL_DAILY_AI_LIMIT = 500;

export async function POST(request: NextRequest) {
  return withCacheControl(await withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Sign in to use the Quill writing assistant.' },
        { status: 401 }
      );
    }

    const userRl = await checkPersistentRateLimit(`rl:ai:user:${session.user.id}`, 10, 600);
    if (!userRl.allowed) {
      return NextResponse.json(
        { error: 'Quill assistant rate limit reached. Please wait a few minutes.' },
        { status: 429, headers: { 'Retry-After': String(Math.max(1, userRl.retryAfterSec)) } }
      );
    }

    const globalRl = await checkPersistentRateLimit('rl:ai:global:day', GLOBAL_DAILY_AI_LIMIT, 86400);
    if (!globalRl.allowed) {
      return NextResponse.json(
        { error: 'Daily Quill assistant limit reached. Please try again tomorrow.' },
        { status: 429, headers: { 'Retry-After': String(Math.max(1, globalRl.retryAfterSec)) } }
      );
    }

    const rawBody = await readJsonBody(request, 8192);
    if (!rawBody.ok) {
      return NextResponse.json({ error: rawBody.error }, { status: rawBody.status });
    }
    const prompt = (rawBody.data as { prompt?: unknown } | null)?.prompt;
    if (typeof prompt !== 'string' || prompt.trim().length < 5 || prompt.length > 2000) {
      return NextResponse.json(
        { error: 'Provide a draft between 5 and 2000 characters.' },
        { status: 400 }
      );
    }

    const result = streamText({
      model: google('gemini-2.5-flash'),
      maxTokens: 350,
      abortSignal: request.signal,
      system:
        'You are an 1886 literary correspondence editor. Gently refine the user draft into warm, natural, authentic late-19th-century epistolary prose while strictly preserving the original meaning and keeping the response under 220 words. Return only the polished letter body.',
      prompt,
    });

    return result.toDataStreamResponse();
  }), CACHE_CONTROL.privateNoStore);
}
