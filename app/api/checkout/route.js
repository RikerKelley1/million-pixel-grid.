import { NextResponse } from 'next/server';

export async function POST(req) {
  try {
    const { x, y, w, h, mode, color, origin } = await req.json();
    const pixelCount = Math.max(1, Number(w) * Number(h));
    // $1.00 per pixel (100 cents), min $0.50 (50 cents), max $999,999.99 (99,999,999 cents - Stripe unit_amount limit)
    const unitAmountCents = Math.min(99999999, Math.max(50, pixelCount * 100));

    const params = new URLSearchParams();
    params.append('mode', 'payment');
    params.append('success_url', `${origin}/?paid=1&session_id={CHECKOUT_SESSION_ID}`);
    params.append('cancel_url', `${origin}/?canceled=1`);
    params.append('line_items[0][price_data][currency]', 'usd');
    params.append('line_items[0][price_data][product_data][name]', `${w}×${h} Pixel Block (${pixelCount.toLocaleString()} px) at (${x}, ${y})`);
    params.append('line_items[0][price_data][unit_amount]', String(unitAmountCents));
    params.append('line_items[0][quantity]', '1');

    params.append('metadata[x]', String(x));
    params.append('metadata[y]', String(y));
    params.append('metadata[w]', String(w));
    params.append('metadata[h]', String(h));
    params.append('metadata[mode]', mode === 'image' ? 'image' : 'color');
    params.append('metadata[color]', color || '');

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const session = await stripeRes.json();
    if (!stripeRes.ok) {
      return NextResponse.json({ error: session.error?.message || 'Stripe error' }, { status: 400 });
    }

    return NextResponse.json({ url: session.url, id: session.id });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
