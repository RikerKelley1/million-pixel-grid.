'use client';

import { useEffect, useRef, useState } from 'react';

export default function Home() {
  const canvasRef = useRef(null);
  const viewportRef = useRef(null);

  // Camera & zoom state
  const [zoom, setZoom] = useState(0.75);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
  const [spacePressed, setSpacePressed] = useState(false);

  // Selection box state (draggable directly on the grid)
  const [selection, setSelection] = useState({ x: 450, y: 450, w: 100, h: 100 });
  const [isDraggingBox, setIsDraggingBox] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [hoverCoords, setHoverCoords] = useState({ x: 0, y: 0 });

  // Customization state
  const [mode, setMode] = useState('color'); // 'color' | 'image'
  const [fillColor, setFillColor] = useState('#3b82f6');
  const [uploadedImg, setUploadedImg] = useState(null);
  const [fileName, setFileName] = useState('');

  // Placed blocks (local preview until Stripe + Supabase are connected)
  const [placedBlocks, setPlacedBlocks] = useState([]);

  // Calculate total used pixels
  const pixelsUsed = placedBlocks.reduce((sum, b) => sum + b.w * b.h, 0);

  // Track Spacebar for easy hand-panning
  useEffect(() => {
    const down = (e) => {
      if (e.code === 'Space' && document.activeElement.tagName !== 'INPUT') {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const up = (e) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Convert mouse event to 0..1000 grid coordinates
  const clientToGrid = (clientX, clientY) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((clientX - rect.left) / rect.width) * 1000);
    const y = Math.floor(((clientY - rect.top) / rect.height) * 1000);
    return {
      x: Math.max(0, Math.min(999, x)),
      y: Math.max(0, Math.min(999, y)),
    };
  };

  // Zoom around the center of the viewport smoothly
  const changeZoom = (newZoom) => {
    const clamped = Math.max(0.4, Math.min(16, Number(newZoom.toFixed(2))));
    const vp = viewportRef.current;
    if (!vp) {
      setZoom(clamped);
      return;
    }
    const centerX = vp.scrollLeft + vp.clientWidth / 2;
    const centerY = vp.scrollTop + vp.clientHeight / 2;
    const ratio = clamped / zoom;

    setZoom(clamped);
    requestAnimationFrame(() => {
      vp.scrollLeft = centerX * ratio - vp.clientWidth / 2;
      vp.scrollTop = centerY * ratio - vp.clientHeight / 2;
    });
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setUploadedImg(img);
        setMode('image');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const updateSize = (newW, newH) => {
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

  // Render the 1000x1000 canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Clean white canvas
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1000, 1000);

    // Adaptive grid lines based on zoom level
    if (zoom >= 6) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 0.08;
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
    } else if (zoom >= 1.2) {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.6)';
      ctx.lineWidth = 0.35;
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

    // Draw placed blocks
    placedBlocks.forEach((b) => {
      if (b.mode === 'image' && b.img) {
        ctx.drawImage(b.img, b.x, b.y, b.w, b.h);
      } else {
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
      }
    });

    // Draw draggable selection preview
    ctx.save();
    if (mode === 'image' && uploadedImg) {
      ctx.globalAlpha = 0.9;
      ctx.drawImage(uploadedImg, selection.x, selection.y, selection.w, selection.h);
    } else {
      ctx.fillStyle = fillColor;
      ctx.globalAlpha = 0.75;
      ctx.fillRect(selection.x, selection.y, selection.w, selection.h);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(0.6, 2 / zoom);
    ctx.setLineDash([4 / zoom, 3 / zoom]);
    ctx.strokeRect(selection.x, selection.y, selection.w, selection.h);
    ctx.restore();
  }, [zoom, selection, mode, fillColor, uploadedImg, placedBlocks]);

  const handleMouseDown = (e) => {
    if (e.button === 2) return; // handled by contextmenu for deleting
    const vp = viewportRef.current;

    // Middle-click or Space+click pans the viewport
    if (e.button === 1 || spacePressed) {
      setIsPanning(true);
      setPanStart({
        x: e.clientX,
        y: e.clientY,
        scrollLeft: vp.scrollLeft,
        scrollTop: vp.scrollTop,
      });
      return;
    }

    const pt = clientToGrid(e.clientX, e.clientY);

    // Check if user grabbed inside the current selection box to drag it
    const insideBox =
      pt.x >= selection.x &&
      pt.x <= selection.x + selection.w &&
      pt.y >= selection.y &&
      pt.y <= selection.y + selection.h;

    if (insideBox) {
      setIsDraggingBox(true);
      setDragOffset({ x: pt.x - selection.x, y: pt.y - selection.y });
    } else {
      // Otherwise jump selection box to clicked spot and allow dragging immediately
      const newX = Math.max(0, Math.min(1000 - selection.w, pt.x - Math.floor(selection.w / 2)));
      const newY = Math.max(0, Math.min(1000 - selection.h, pt.y - Math.floor(selection.h / 2)));
      setSelection((prev) => ({ ...prev, x: newX, y: newY }));
      setIsDraggingBox(true);
      setDragOffset({ x: pt.x - newX, y: pt.y - newY });
    }
  };

  const handleMouseMove = (e) => {
    if (isPanning) {
      const vp = viewportRef.current;
      vp.scrollLeft = panStart.scrollLeft - (e.clientX - panStart.x);
      vp.scrollTop = panStart.scrollTop - (e.clientY - panStart.y);
      return;
    }

    const pt = clientToGrid(e.clientX, e.clientY);
    setHoverCoords(pt);

    if (isDraggingBox) {
      const nextX = Math.max(0, Math.min(1000 - selection.w, pt.x - dragOffset.x));
      const nextY = Math.max(0, Math.min(1000 - selection.h, pt.y - dragOffset.y));
      setSelection((prev) => ({ ...prev, x: nextX, y: nextY }));
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
    setIsDraggingBox(false);
  };

  // Right-click on a placed block to remove it
  const handleContextMenu = (e) => {
    e.preventDefault();
    const pt = clientToGrid(e.clientX, e.clientY);
    setPlacedBlocks((prev) => {
      for (let i = prev.length - 1; i >= 0; i--) {
        const b = prev[i];
        if (pt.x >= b.x && pt.x < b.x + b.w && pt.y >= b.y && pt.y < b.y + b.h) {
          return prev.filter((_, idx) => idx !== i);
        }
      }
      return prev;
    });
  };

  const handlePlaceBlock = () => {
    setPlacedBlocks((prev) => [
      ...prev,
      {
        id: Date.now(),
        ...selection,
        mode,
        color: fillColor,
        img: uploadedImg,
      },
    ]);
  };

  const handleUndo = () => {
    setPlacedBlocks((prev) => prev.slice(0, -1));
  };

  const selectedPixels = selection.w * selection.h;

  return (
    <div style={{ minHeight: '100vh', background: '#0b1120', color: '#f8fafc', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px 20px', boxSizing: 'border-box' }}>
      {/* Top Bar with Title & Live Pixel Counter */}
      <header style={{ width: '100%', maxWidth: '1120px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em' }}>
            The Million Pixel Grid
          </h1>
          <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#94a3b8' }}>
            1,000 × 1,000 interactive canvas • Drag your preview box on the grid to position it
          </p>
        </div>

        {/* Live Used Pixels Counter */}
        <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '10px', padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8' }}>
              Pixels Used
            </div>
            <div style={{ fontSize: '16px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {pixelsUsed.toLocaleString()} <span style={{ color: '#64748b', fontWeight: 400 }}>/ 1,000,000</span>
            </div>
          </div>
        </div>
      </header>

      {/* Clean 3-Step Control Bar */}
      <div style={{ width: '100%', maxWidth: '1120px', background: '#1e293b', border: '1px solid #334155', borderRadius: '10px', padding: '12px 16px', marginBottom: '14px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
        {/* Step 1: Size */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={stepBadgeStyle}>1. Size</span>
          <input
            type="number"
            min={1}
            max={1000}
            value={selection.w}
            onChange={(e) => updateSize(e.target.value, selection.h)}
            style={inputStyle}
            title="Width in pixels"
          />
          <span style={{ color: '#64748b' }}>×</span>
          <input
            type="number"
            min={1}
            max={1000}
            value={selection.h}
            onChange={(e) => updateSize(selection.w, e.target.value)}
            style={inputStyle}
            title="Height in pixels"
          />
          <span style={{ fontSize: '12px', color: '#94a3b8' }}>
            ({selectedPixels.toLocaleString()} px)
          </span>
        </div>

        {/* Step 2: Color or Image */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={stepBadgeStyle}>2. Fill</span>
          <button
            onClick={() => setMode('color')}
            style={{ ...btnStyle, background: mode === 'color' ? '#2563eb' : '#334155' }}
          >
            Color
          </button>
          <input
            type="color"
            value={fillColor}
            onChange={(e) => { setFillColor(e.target.value); setMode('color'); }}
            style={{ width: '34px', height: '32px', border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}
            title="Pick a color"
          />
          <label style={{ ...btnStyle, background: mode === 'image' ? '#2563eb' : '#334155' }}>
            {fileName ? 'Change Image' : 'Upload Image'}
            <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
          </label>
        </div>

        {/* Step 3: Place or Remove */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={stepBadgeStyle}>3. Place</span>
          <button onClick={handlePlaceBlock} style={{ ...btnStyle, background: '#16a34a' }}>
            Place Block
          </button>
          <button
            onClick={handleUndo}
            disabled={placedBlocks.length === 0}
            style={{ ...btnStyle, opacity: placedBlocks.length === 0 ? 0.45 : 1 }}
            title="Remove most recently placed block"
          >
            Undo
          </button>
          {placedBlocks.length > 0 && (
            <button
              onClick={() => setPlacedBlocks([])}
              style={{ ...btnStyle, background: '#991b1b' }}
              title="Clear all blocks"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Centered Viewport & Zoom Controls */}
      <div style={{ width: '100%', maxWidth: '1120px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', fontSize: '12px', color: '#94a3b8' }}>
          <span>
            Cursor: ({hoverCoords.x}, {hoverCoords.y}) • Block Pos: ({selection.x}, {selection.y}) • Right-click a block to delete • Hold Space + Drag to pan
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button onClick={() => changeZoom(zoom / 1.4)} style={miniBtnStyle}>−</button>
            <span style={{ minWidth: '48px', textAlign: 'center', color: '#e2e8f0', fontWeight: 600 }}>
              {Math.round(zoom * 100)}%
            </span>
            <button onClick={() => changeZoom(zoom * 1.4)} style={miniBtnStyle}>+</button>
            <button onClick={() => changeZoom(0.75)} style={miniBtnStyle}>Fit</button>
          </div>
        </div>

        {/* Centered Scrollable Grid Container */}
        <div
          ref={viewportRef}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          style={{
            width: '100%',
            height: '72vh',
            overflow: 'auto',
            background: '#020617',
            border: '2px solid #334155',
            borderRadius: '10px',
            display: 'grid',
            placeItems: 'center',
            padding: '24px',
            boxSizing: 'border-box',
          }}
        >
          <canvas
            ref={canvasRef}
            width={1000}
            height={1000}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onContextMenu={handleContextMenu}
            style={{
              width: `${1000 * zoom}px`,
              height: `${1000 * zoom}px`,
              cursor: isPanning || spacePressed ? 'grab' : isDraggingBox ? 'grabbing' : 'move',
              display: 'block',
              boxShadow: '0 0 40px rgba(0,0,0,0.75)',
              imageRendering: zoom >= 3 ? 'pixelated' : 'auto',
            }}
          />
        </div>
      </div>
    </div>
  );
}

const stepBadgeStyle = {
  fontSize: '11px',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: '#94a3b8',
};

const btnStyle = {
  background: '#334155',
  color: '#fff',
  border: 'none',
  padding: '7px 12px',
  borderRadius: '6px',
  cursor: 'pointer',
  fontWeight: 600,
  fontSize: '13px',
};

const miniBtnStyle = {
  background: '#1e293b',
  color: '#e2e8f0',
  border: '1px solid #334155',
  padding: '3px 9px',
  borderRadius: '5px',
  cursor: 'pointer',
  fontWeight: 600,
  fontSize: '12px',
};

const inputStyle = {
  width: '62px',
  padding: '6px 8px',
  borderRadius: '6px',
  border: '1px solid #475569',
  background: '#0f172a',
  color: '#fff',
  fontSize: '13px',
  textAlign: 'center',
};
