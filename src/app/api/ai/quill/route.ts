import { NextRequest, NextResponse } from 'next/server';
import { streamText } from 'ai';
import { google } from '@ai-sdk/google';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import { hashAnonFingerprint } from '@/lib/security/crypto';
import { getClientIp, readJsonBody } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export async function POST(request: NextRequest) {
  return withDbSession(async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    const ip = getClientIp(request);
    const ua = request.headers.get('user-agent') || 'unknown';
    const rl = session?.user
      ? await checkPersistentRateLimit(`rl:ai:user:${session.user.id}`, 10, 600)
      : await checkPersistentRateLimit(`rl:ai:guest:${hashAnonFingerprint(ip, ua)}`, 4, 600);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Quill assistant rate limit reached. Please wait a few minutes.' },
        { status: 429, headers: { 'Retry-After': String(Math.max(1, rl.retryAfterSec)) } }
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
      system:
        'You are an 1886 literary correspondence editor. Gently refine the user draft into warm, natural, authentic late-19th-century epistolary prose while strictly preserving the original meaning and keeping the response under 220 words. Return only the polished letter body.',
      prompt,
    });

    return result.toDataStreamResponse();
  });
}
