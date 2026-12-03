import { NextResponse } from 'next/server';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export async function GET() {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/pixel_blocks?select=id,x,y,w,h,mode,color,image_data,created_at&order=created_at.asc`,
      {
        headers: {
          apikey: SERVICE_KEY,
          Authorization: `Bearer ${SERVICE_KEY}`,
        },
        cache: 'no-store',
      }
    );
    const data = await res.json();
    if (!res.ok) {
      return NextResponse.json({ error: data.message || 'Failed to load blocks' }, { status: 500 });
    }
    return NextResponse.json({ blocks: data });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { x, y, w, h, mode, color, imageData, stripeSessionId } = body;

    // Basic bounds check
    if (
      typeof x !== 'number' || typeof y !== 'number' ||
      typeof w !== 'number' || typeof h !== 'number' ||
      x < 0 || y < 0 || w < 1 || h < 1 || x + w > 1000 || y + h > 1000
    ) {
      return NextResponse.json({ error: 'Invalid pixel coordinates or size' }, { status: 400 });
    }

    // Check for overlap before inserting
    const existingRes = await fetch(
      `${SUPABASE_URL}/rest/v1/pixel_blocks?select=id,x,y,w,h`,
      {
        headers: {
          apikey: SERVICE_KEY,
          Authorization: `Bearer ${SERVICE_KEY}`,
        },
        cache: 'no-store',
      }
    );
    const existing = await existingRes.json();
    const overlaps = Array.isArray(existing) && existing.some(
      (b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y
    );

    if (overlaps) {
      return NextResponse.json(
        { error: 'Those pixels are already purchased and locked by someone else.' },
        { status: 409 }
      );
    }

    const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/pixel_blocks`, {
      method: 'POST',
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        x,
        y,
        w,
        h,
        mode: mode === 'image' ? 'image' : 'color',
        color: color || null,
        image_data: mode === 'image' ? imageData || null : null,
        stripe_session_id: stripeSessionId || null,
      }),
    });

    const inserted = await insertRes.json();
    if (!insertRes.ok) {
      return NextResponse.json({ error: inserted.message || 'Could not lock pixels' }, { status: 400 });
    }

    return NextResponse.json({ block: Array.isArray(inserted) ? inserted[0] : inserted });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
