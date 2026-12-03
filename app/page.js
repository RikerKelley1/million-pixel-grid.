'use client';

import { useEffect, useRef, useState } from 'react';

export default function Home() {
  const canvasRef = useRef(null);
  const [zoom, setZoom] = useState(1); // 1 = 1000px wide, up to 20 = individual pixels
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // Selection & purchase customization
  const [selection, setSelection] = useState({ x: 400, y: 400, w: 50, h: 50 });
  const [hoverCoords, setHoverCoords] = useState({ x: 0, y: 0 });
  const [mode, setMode] = useState('color'); // 'color' or 'image'
  const [fillColor, setFillColor] = useState('#2563eb');
  const [uploadedImg, setUploadedImg] = useState(null); // HTMLImageElement
  const [uploadedImgUrl, setUploadedImgUrl] = useState('');
  const [purchasedBlocks, setPurchasedBlocks] = useState([]); // Real purchases only (starts empty)

  // Convert screen/client coordinates to 0..1000 grid coordinates
  const clientToGrid = (clientX, clientY) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1000 / rect.width;
    const scaleY = 1000 / rect.height;
    const gx = Math.floor((clientX - rect.left) * scaleX);
    const gy = Math.floor((clientY - rect.top) * scaleY);
    return {
      x: Math.max(0, Math.min(999, gx)),
      y: Math.max(0, Math.min(999, gy)),
    };
  };

  // Handle image file upload
  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setUploadedImg(img);
        setUploadedImgUrl(reader.result);
        setMode('image');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  // Update width/height while keeping block inside 0..1000
  const updateBlockSize = (newW, newH) => {
    const w = Math.max(1, Math.min(1000, Number(newW) || 1));
    const h = Math.max(1, Math.min(1000, Number(newH) || 1));
    setSelection((prev) => ({
      ...prev,
      x: Math.min(prev.x, 1000 - w),
      y: Math.min(prev.y, 1000 - h),
      w,
      h,
    }));
  };

  // Draw the 1000x1000 canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 1000, 1000);

    // Base 1000x1000 white canvas
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1000, 1000);

    // Subtle grid lines: show 10px grid normally, 1px pixel lines when zoomed in closely
    if (zoom >= 8) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 0.05;
      for (let i = 0; i <= 1000; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 1000);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(1000, i);
        ctx.stroke();
      }
    } else if (zoom >= 1.5) {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.5)';
      ctx.lineWidth = 0.25;
      for (let i = 0; i <= 1000; i += 10) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 1000);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(1000, i);
        ctx.stroke();
      }
    }

    // Draw saved/purchased blocks
    purchasedBlocks.forEach((b) => {
      if (b.mode === 'image' && b.img) {
        ctx.drawImage(b.img, b.x, b.y, b.w, b.h);
      } else {
        ctx.fillStyle = b.color || '#2563eb';
        ctx.fillRect(b.x, b.y, b.w, b.h);
      }
    });

    // Preview current selection on the grid
    ctx.save();
    if (mode === 'image' && uploadedImg) {
      ctx.globalAlpha = 0.85;
      ctx.drawImage(uploadedImg, selection.x, selection.y, selection.w, selection.h);
    } else {
      ctx.fillStyle = fillColor;
      ctx.globalAlpha = 0.65;
      ctx.fillRect(selection.x, selection.y, selection.w, selection.h);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(0.5, 2 / zoom);
    ctx.strokeRect(selection.x, selection.y, selection.w, selection.h);
    ctx.restore();
  }, [zoom, selection, mode, fillColor, uploadedImg, purchasedBlocks]);

  const handleMouseDown = (e) => {
    // Middle click or Shift+click pans the view; normal click places selection box
    if (e.button === 1 || e.shiftKey) {
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
      return;
    }
    const pt = clientToGrid(e.clientX, e.clientY);
    setSelection((prev) => ({
      ...prev,
      x: Math.min(pt.x, 1000 - prev.w),
      y: Math.min(pt.y, 1000 - prev.h),
    }));
  };

  const handleMouseMove = (e) => {
    if (isPanning) {
      setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
      return;
    }
    setHoverCoords(clientToGrid(e.clientX, e.clientY));
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  // Preview placing locally right now (will connect to Stripe + database in Phase 2)
  const handlePreviewPlace = () => {
    const newBlock = {
      ...selection,
      mode,
      color: fillColor,
      img: uploadedImg,
      imgUrl: uploadedImgUrl,
    };
    setPurchasedBlocks((prev) => [...prev, newBlock]);
  };

  const totalPixels = selection.w * selection.h;

  return (
    <div style={{ minHeight: '100vh', padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px', alignItems: 'center' }}>
      <header style={{ width: '100%', maxWidth: '1100px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px' }}>Million Pixel Grid (1000 × 1000)</h1>
          <p style={{ margin: '4px 0 0 0', color: '#94a3b8', fontSize: '13px' }}>
            Hover/Click: ({hoverCoords.x}, {hoverCoords.y}) • Zoom: {zoom}x • Tip: Shift+Drag (or middle-drag) to pan
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={() => setZoom((z) => Math.max(0.5, +(z / 1.5).toFixed(2)))} style={btnStyle}>- Zoom</button>
          <button onClick={() => setZoom(1)} style={btnStyle}>1x</button>
          <button onClick={() => setZoom((z) => Math.min(20, +(z * 1.5).toFixed(2)))} style={btnStyle}>+ Zoom</button>
          <button onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} style={btnStyle}>Reset View</button>
        </div>
      </header>

      {/* Block Size, Color, and Image Controls */}
      <section style={{ width: '100%', maxWidth: '1100px', background: '#1e293b', border: '1px solid #334155', borderRadius: '8px', padding: '14px', display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={labelStyle}>
            X:
            <input
              type="number"
              min={0}
              max={1000 - selection.w}
              value={selection.x}
              onChange={(e) => setSelection((s) => ({ ...s, x: Math.max(0, Math.min(1000 - s.w, Number(e.target.value) || 0)) }))}
              style={numInputStyle}
            />
          </label>
          <label style={labelStyle}>
            Y:
            <input
              type="number"
              min={0}
              max={1000 - selection.h}
              value={selection.y}
              onChange={(e) => setSelection((s) => ({ ...s, y: Math.max(0, Math.min(1000 - s.h, Number(e.target.value) || 0)) }))}
              style={numInputStyle}
            />
          </label>
          <label style={labelStyle}>
            Width (px):
            <input
              type="number"
              min={1}
              max={1000}
              value={selection.w}
              onChange={(e) => updateBlockSize(e.target.value, selection.h)}
              style={numInputStyle}
            />
          </label>
          <label style={labelStyle}>
            Height (px):
            <input
              type="number"
              min={1}
              max={1000}
              value={selection.h}
              onChange={(e) => updateBlockSize(selection.w, e.target.value)}
              style={numInputStyle}
            />
          </label>
        </div>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            onClick={() => setMode('color')}
            style={{ ...btnStyle, background: mode === 'color' ? '#2563eb' : '#334155' }}
          >
            Solid Color
          </button>
          <input
            type="color"
            value={fillColor}
            onChange={(e) => { setFillColor(e.target.value); setMode('color'); }}
            style={{ width: '40px', height: '34px', border: 'none', background: 'transparent', cursor: 'pointer' }}
          />

          <label style={{ ...btnStyle, background: mode === 'image' ? '#2563eb' : '#334155' }}>
            Import Image
            <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
          </label>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <span style={{ fontSize: '14px' }}>
            <strong>{totalPixels.toLocaleString()}</strong> pixels ({selection.w}×{selection.h})
          </span>
          <button onClick={handlePreviewPlace} style={{ ...btnStyle, background: '#16a34a' }}>
            Test Place Block
          </button>
        </div>
      </section>

      {/* Scrollable/Pannable 1000x1000 Grid Viewport */}
      <div
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{
          width: '100%',
          maxWidth: '1100px',
          height: '72vh',
          overflow: 'auto',
          border: '3px solid #334155',
          borderRadius: '6px',
          background: '#020617',
          position: 'relative',
        }}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px)`,
            display: 'inline-block',
          }}
        >
          <canvas
            ref={canvasRef}
            width={1000}
            height={1000}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            style={{
              width: `${1000 * zoom}px`,
              height: `${1000 * zoom}px`,
              cursor: isPanning ? 'grabbing' : 'crosshair',
              display: 'block',
              imageRendering: zoom >= 4 ? 'pixelated' : 'auto',
            }}
          />
        </div>
      </div>
    </div>
  );
}

const btnStyle = {
  background: '#334155',
  color: '#fff',
  border: 'none',
  padding: '8px 12px',
  borderRadius: '6px',
  cursor: 'pointer',
  fontWeight: 'bold',
  fontSize: '13px',
};

const labelStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  fontSize: '13px',
  color: '#e2e8f0',
};

const numInputStyle = {
  width: '68px',
  padding: '6px',
  borderRadius: '4px',
  border: '1px solid #475569',
  background: '#0f172a',
  color: '#fff',
  fontSize: '13px',
};
