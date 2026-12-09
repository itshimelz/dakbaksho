import { NextRequest, NextResponse } from 'next/server';
import { streamText } from 'ai';
import { google } from '@ai-sdk/google';
import { auth } from '@/lib/auth';
import { checkRateLimit } from '@/lib/security/rate-limit';

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  const key = session?.user ? `rl:ai:${session.user.id}` : 'rl:ai:guest';
  const rl = await checkRateLimit(key, 6, 6 / 300);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Quill assistant rate limit reached.' }, { status: 429 });
  }

  const { prompt } = (await request.json()) as { prompt?: string };
  if (!prompt || prompt.trim().length < 5 || prompt.length > 2000) {
    return NextResponse.json({ error: 'Provide a draft between 5 and 2000 characters.' }, { status: 400 });
  }

  const result = streamText({
    model: google('gemini-2.5-flash'),
    system:
      'You are an 1886 literary correspondence editor. Gently refine the user draft into warm, natural, authentic late-19th-century epistolary prose while strictly preserving the original meaning and keeping the response under 220 words. Return only the polished letter body.',
    prompt,
  });

  return result.toDataStreamResponse();
}
