import { NextResponse } from 'next/server';

export async function POST(req) {
  try {
    const { x, y, w, h, mode, color, imageData, origin } = await req.json();
    const pixelCount = Math.max(1, Number(w) * Number(h));
    // Example: $0.01 per pixel in cents (minimum 50 cents for Stripe)
    const unitAmountCents = Math.max(50, pixelCount * 1);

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
    // Store small/medium image data if under Stripe metadata limit (500 chars per key)
    if (mode === 'image' && imageData && imageData.length <= 490) {
      params.append('metadata[imageData]', imageData);
    }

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
