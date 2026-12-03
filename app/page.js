'use client';

import { useEffect, useRef, useState } from 'react';

const COLORS = [
  '#991b1b', '#dc2626', '#ef4444', '#f87171',
  '#9a3412', '#ea580c', '#f97316', '#fb923c',
  '#a16207', '#eab308', '#facc15', '#84cc16',
  '#15803d', '#22c55e', '#10b981', '#14b8a6',
  '#0891b2', '#06b6d4', '#0ea5e9', '#3b82f6',
  '#1d4ed8', '#6366f1', '#8b5cf6', '#a855f7',
  '#db2777', '#ec4899', '#f43f5e', '#64748b',
  '#334155', '#0f172a',
];

export default function Home() {
  const canvasRef = useRef(null);
  const vpRef = useRef(null);

  const [zoom, setZoom] = useState(0.75);
  const [panning, setPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0, left: 0, top: 0 });
  const [spaceDown, setSpaceDown] = useState(false);

  const [box, setBox] = useState({ x: 450, y: 450, w: 100, h: 100 });
  const [dragging, setDragging] = useState(false);
  const [movedWhileDown, setMovedWhileDown] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const [mode, setMode] = useState('color');
  const [color, setColor] = useState('#3b82f6');
  const [img, setImg] = useState(null);
  const [imgDataUrl, setImgDataUrl] = useState('');
  const [ratio, setRatio] = useState(1);
  const [erasing, setErasing] = useState(false);
  const [blocks, setBlocks] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  const usedPixels = blocks.reduce((sum, b) => sum + b.w * b.h, 0);

  // Load locked blocks from Supabase on page load
  const loadBlocks = async () => {
    try {
      const res = await fetch('/api/blocks', { cache: 'no-store' });
      const data = await res.json();
      if (!Array.isArray(data.blocks)) return;

      const hydrated = await Promise.all(
        data.blocks.map(
          (b) =>
            new Promise((resolve) => {
              if (b.mode === 'image' && b.image_data) {
                const el = new Image();
                el.onload = () => resolve({ ...b, img: el, locked: true });
                el.onerror = () => resolve({ ...b, locked: true });
                el.src = b.image_data;
              } else {
                resolve({ ...b, locked: true });
              }
            })
        )
      );
      setBlocks(hydrated);
    } catch {}
  };

  useEffect(() => {
    loadBlocks();

    // Handle return from Stripe Checkout
    const params = new URLSearchParams(window.location.search);
    if (params.get('paid') === '1') {
      const pendingRaw = sessionStorage.getItem('pendingPixelPurchase');
      if (pendingRaw) {
        const pending = JSON.parse(pendingRaw);
        sessionStorage.removeItem('pendingPixelPurchase');
        fetch('/api/blocks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...pending,
            stripeSessionId: params.get('session_id') || String(Date.now()),
          }),
        })
          .then((r) => r.json())
          .then((res) => {
            if (res.error) setStatusMsg(res.error);
            else setStatusMsg('Payment complete! Your pixels are now permanently locked.');
            loadBlocks();
          });
      } else {
        setStatusMsg('Payment complete!');
        loadBlocks();
      }
      window.history.replaceState({}, '', '/');
    } else if (params.get('canceled') === '1') {
      setStatusMsg('Checkout canceled — no pixels were locked.');
      window.history.replaceState({}, '', '/');
    }
  }, []);

  useEffect(() => {
    const down = (e) => {
      if (e.code === 'Space' && document.activeElement.tagName !== 'INPUT') {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const up = (e) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const toGrid = (cx, cy) => {
    const r = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(999, Math.floor(((cx - r.left) / r.width) * 1000))),
      y: Math.max(0, Math.min(999, Math.floor(((cy - r.top) / r.height) * 1000))),
    };
  };

  const setZoomSmooth = (next) => {
    const z = Math.max(0.4, Math.min(16, Number(next.toFixed(2))));
    const vp = vpRef.current;
    if (!vp) return setZoom(z);
    const cx = vp.scrollLeft + vp.clientWidth / 2;
    const cy = vp.scrollTop + vp.clientHeight / 2;
    const k = z / zoom;
    setZoom(z);
    requestAnimationFrame(() => {
      vp.scrollLeft = cx * k - vp.clientWidth / 2;
      vp.scrollTop = cy * k - vp.clientHeight / 2;
    });
  };

  const fitSize = (val, r) => {
    const n = Math.max(1, Math.min(1000, Number(val) || 1));
    let w = r >= 1 ? n : Math.max(1, Math.round(n * r));
    let h = r >= 1 ? Math.max(1, Math.round(n / r)) : n;
    if (w > 1000) { w = 1000; h = Math.max(1, Math.round(1000 / r)); }
    if (h > 1000) { h = 1000; w = Math.max(1, Math.round(1000 * r)); }
    return { w, h };
  };

  const onUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const pic = new Image();
      pic.onload = () => {
        const r = pic.naturalWidth && pic.naturalHeight ? pic.naturalWidth / pic.naturalHeight : 1;
        const fitted = fitSize(Math.max(box.w, box.h, 50), r);
        setImg(pic);
        setImgDataUrl(dataUrl);
        setRatio(r);
        setMode('image');
        setBox((b) => ({
          ...b,
          x: Math.min(b.x, 1000 - fitted.w),
          y: Math.min(b.y, 1000 - fitted.h),
          w: fitted.w,
          h: fitted.h,
        }));
      };
      pic.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const onSizeChange = (nw, nh, axis) => {
    if (mode === 'image' && img) {
      const target = axis === 'h' ? (Number(nh) || 1) * ratio : Number(nw) || 1;
      const fitted = fitSize(target, ratio);
      setBox((b) => ({
        ...b,
        x: Math.min(b.x, 1000 - fitted.w),
        y: Math.min(b.y, 1000 - fitted.h),
        w: fitted.w,
        h: fitted.h,
      }));
      return;
    }
    const w = Math.max(1, Math.min(1000, Number(nw) || 1));
    const h = Math.max(1, Math.min(1000, Number(nh) || 1));
    setBox((b) => ({ ...b, x: Math.min(b.x, 1000 - w), y: Math.min(b.y, 1000 - h), w, h }));
  };

  const isOverlappingLocked = (candidate) =>
    blocks.some(
      (b) =>
        b.locked &&
        candidate.x < b.x + b.w &&
        candidate.x + candidate.w > b.x &&
        candidate.y < b.y + b.h &&
        candidate.y + candidate.h > b.y
    );

  // Start Stripe Checkout for the selected pixels
  const startCheckout = async () => {
    if (isOverlappingLocked(box)) {
      setStatusMsg('That spot overlaps already-locked pixels. Move your selection first.');
      return;
    }
    setCheckingOut(true);
    setStatusMsg('');
    try {
      sessionStorage.setItem(
        'pendingPixelPurchase',
        JSON.stringify({
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
          mode,
          color,
          imageData: mode === 'image' ? imgDataUrl : '',
        })
      );
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
          mode,
          color,
          imageData: mode === 'image' ? imgDataUrl : '',
          origin: window.location.origin,
        }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        setStatusMsg(data.error || 'Could not start Stripe checkout.');
        setCheckingOut(false);
      }
    } catch (err) {
      setStatusMsg(err.message);
      setCheckingOut(false);
    }
  };

  // Only unlocked preview blocks can be erased; locked purchased blocks cannot be removed
  const erasePoint = (pt) => {
    setBlocks((prev) => {
      for (let i = prev.length - 1; i >= 0; i--) {
        const b = prev[i];
        if (pt.x >= b.x && pt.x < b.x + b.w && pt.y >= b.y && pt.y < b.y + b.h) {
          if (b.locked) {
            setStatusMsg('Those pixels are locked because they were purchased.');
            return prev;
          }
          return prev.filter((_, idx) => idx !== i);
        }
      }
      return prev;
    });
  };

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1000, 1000);

    if (zoom >= 6) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 0.08;
      for (let i = 0; i <= 1000; i++) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1000); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1000, i); ctx.stroke();
      }
    }

    blocks.forEach((b) => {
      if (b.mode === 'image' && b.img) ctx.drawImage(b.img, b.x, b.y, b.w, b.h);
      else { ctx.fillStyle = b.color; ctx.fillRect(b.x, b.y, b.w, b.h); }
    });

    if (mode !== 'eraser') {
      const conflict = isOverlappingLocked(box);
      ctx.save();
      if (mode === 'image' && img) {
        ctx.globalAlpha = 0.9;
        ctx.drawImage(img, box.x, box.y, box.w, box.h);
      } else {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = conflict ? '#facc15' : '#ef4444';
      ctx.lineWidth = Math.max(0.6, 2 / zoom);
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.strokeRect(box.x, box.y, box.w, box.h);
      ctx.restore();
    }
  }, [zoom, box, mode, color, img, blocks]);

  const onDown = (e) => {
    if (e.button === 2) return;
    const vp = vpRef.current;
    if (e.button === 1 || spaceDown) {
      setPanning(true);
      setPanStart({ x: e.clientX, y: e.clientY, left: vp.scrollLeft, top: vp.scrollTop });
      return;
    }
    const pt = toGrid(e.clientX, e.clientY);
    if (mode === 'eraser') { setErasing(true); erasePoint(pt); return; }

    const inside = pt.x >= box.x && pt.x <= box.x + box.w && pt.y >= box.y && pt.y <= box.y + box.h;
    const nx = inside ? box.x : Math.max(0, Math.min(1000 - box.w, pt.x - Math.floor(box.w / 2)));
    const ny = inside ? box.y : Math.max(0, Math.min(1000 - box.h, pt.y - Math.floor(box.h / 2)));
    setBox((b) => ({ ...b, x: nx, y: ny }));
    setDragging(true);
    setMovedWhileDown(false);
    setOffset({ x: pt.x - nx, y: pt.y - ny });
  };

  const onMove = (e) => {
    if (panning) {
      vpRef.current.scrollLeft = panStart.left - (e.clientX - panStart.x);
      vpRef.current.scrollTop = panStart.top - (e.clientY - panStart.y);
      return;
    }
    const pt = toGrid(e.clientX, e.clientY);
    if (mode === 'eraser' && erasing) return erasePoint(pt);
    if (dragging) {
      setMovedWhileDown(true);
      setBox((b) => ({
        ...b,
        x: Math.max(0, Math.min(1000 - b.w, pt.x - offset.x)),
        y: Math.max(0, Math.min(1000 - b.h, pt.y - offset.y)),
      }));
    }
  };

  const onUp = () => {
    setPanning(false);
    setDragging(false);
    setMovedWhileDown(false);
    setErasing(false);
  };
  
const pixelTotal = box.w * box.h;
  const priceDollars = Math.min(10000, Math.max(0.5, pixelTotal * 1)).toFixed(2);

  return (
    <div style={{ minHeight: '100vh', padding: '16px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', boxSizing: 'border-box' }}>
      <header style={{ width: '100%', maxWidth: '1120px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '22px' }}>The Million Pixel Grid</h1>
          <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#94a3b8' }}>
            Drag box to position • Click Buy & Lock to pay via Stripe and permanently lock pixels
          </p>
        </div>
        <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '10px', padding: '8px 16px' }}>
          <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase' }}>Locked Pixels</div>
          <div style={{ fontSize: '16px', fontWeight: 700 }}>{usedPixels.toLocaleString()} / 1,000,000</div>
        </div>
      </header>

      {statusMsg && (
        <div style={{ width: '100%', maxWidth: '1120px', background: '#172554', border: '1px solid #3b82f6', borderRadius: '8px', padding: '10px 14px', marginBottom: '10px', fontSize: '13px' }}>
          {statusMsg}
        </div>
      )}

      <div style={{ width: '100%', maxWidth: '1120px', background: '#1e293b', border: '1px solid #334155', borderRadius: '10px', padding: '12px 16px', marginBottom: '10px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <input type="number" min={1} max={1000} value={box.w} onChange={(e) => onSizeChange(e.target.value, box.h, 'w')} style={inp} />
          <span>×</span>
          <input type="number" min={1} max={1000} value={box.h} onChange={(e) => onSizeChange(box.w, e.target.value, 'h')} style={inp} />
          <span style={{ fontSize: '12px', color: '#94a3b8' }}>({pixelTotal.toLocaleString()} px • ${priceDollars})</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', maxWidth: '340px' }}>
          {COLORS.map((hex) => (
            <button
              key={hex}
              onClick={() => { setColor(hex); setMode('color'); }}
              style={{ width: '18px', height: '18px', borderRadius: '4px', background: hex, border: mode === 'color' && color === hex ? '2px solid #fff' : '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', padding: 0 }}
            />
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <label style={{ ...btn, background: mode === 'image' ? '#2563eb' : '#334155', textAlign: 'center' }}>
              Upload Image
              <input type="file" accept="image/*" onChange={onUpload} style={{ display: 'none' }} />
            </label>
            <span style={{ fontSize: '10px', color: '#94a3b8' }}>Use PNG to avoid extra pixels</span>
          </div>
          <button onClick={() => setMode(mode === 'eraser' ? 'color' : 'eraser')} style={{ ...btn, background: mode === 'eraser' ? '#dc2626' : '#334155' }}>
            Eraser
          </button>
          <button onClick={startCheckout} disabled={checkingOut || mode === 'eraser'} style={{ ...btn, background: '#16a34a', opacity: checkingOut || mode === 'eraser' ? 0.5 : 1 }}>
            {checkingOut ? 'Redirecting...' : `Buy & Lock ($${priceDollars})`}
          </button>
        </div>
      </div>

      <div style={{ width: '100%', maxWidth: '1120px', display: 'flex', justifyContent: 'flex-end', gap: '6px', marginBottom: '8px' }}>
        <button onClick={() => setZoomSmooth(zoom / 1.4)} style={mini}>−</button>
        <span style={{ minWidth: '48px', textAlign: 'center', fontSize: '12px', lineHeight: '24px' }}>{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoomSmooth(zoom * 1.4)} style={mini}>+</button>
        <button onClick={() => setZoomSmooth(0.75)} style={mini}>Fit</button>
      </div>

      <div
        ref={vpRef}
        onMouseUp={onUp}
        onMouseLeave={onUp}
        style={{ width: '100%', maxWidth: '1120px', height: '72vh', overflow: 'auto', background: '#020617', border: '2px solid #334155', borderRadius: '10px', display: 'grid', placeItems: 'center', padding: '24px', boxSizing: 'border-box' }}
      >
        <canvas
          ref={canvasRef}
          width={1000}
          height={1000}
          onMouseDown={onDown}
          onMouseMove={onMove}
          onContextMenu={(e) => { e.preventDefault(); erasePoint(toGrid(e.clientX, e.clientY)); }}
          style={{ width: `${1000 * zoom}px`, height: `${1000 * zoom}px`, cursor: panning || spaceDown ? 'grab' : mode === 'eraser' ? 'cell' : dragging ? 'grabbing' : 'move', display: 'block', boxShadow: '0 0 40px rgba(0,0,0,0.75)', imageRendering: zoom >= 3 ? 'pixelated' : 'auto' }}
        />
      </div>
    </div>
  );
}

const btn = { background: '#334155', color: '#fff', border: 'none', padding: '7px 12px', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, fontSize: '13px' };
const mini = { background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', padding: '3px 9px', borderRadius: '5px', cursor: 'pointer', fontWeight: 600, fontSize: '12px' };
const inp = { width: '62px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #475569', background: '#0f172a', color: '#fff', fontSize: '13px', textAlign: 'center' };
