import { NextRequest, NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/db';

// Horizontally scalable arrival sweeper using PostgreSQL FOR UPDATE SKIP LOCKED
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const result = await db.execute(sql`
    WITH due_letters AS (
      SELECT letter_id, recipient_user_id
      FROM letters
      WHERE delivery_state = 'IN_TRANSIT'
        AND arrives_at <= NOW()
      ORDER BY arrives_at ASC
      LIMIT 500
      FOR UPDATE SKIP LOCKED
    ),
    updated AS (
      UPDATE letters l
      SET delivery_state = 'ARRIVED_AT_POSTBOX',
          version = l.version + 1
      FROM due_letters d
      WHERE l.letter_id = d.letter_id
      RETURNING l.letter_id, l.recipient_user_id
    )
    SELECT COUNT(*)::int AS arrived_count FROM updated;
  `);

  return NextResponse.json({
    ok: true,
    arrivedCount: (result.rows[0] as { arrived_count?: number } | undefined)?.arrived_count ?? 0,
  });
}
