'use client';

export default function GridControls({
  selection,
  updateSize,
  palette,
  tool,
  setTool,
  selectedColor,
  setSelectedColor,
  fileName,
  handleImageUpload,
  handlePlaceBlock,
  handleUndo,
  canUndo,
  zoom,
  changeZoom,
}) {
  const selectedPixels = selection.w * selection.h;

  return (
    <div style={{ width: '100%', maxWidth: '1120px', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
      <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '10px', padding: '12px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={labelTag}>1. Size</span>
          <input type="number" min={1} max={1000} value={selection.w} onChange={(e) => updateSize(e.target.value, selection.h, 'w')} style={numInput} />
          <span style={{ color: '#64748b' }}>×</span>
          <input type="number" min={1} max={1000} value={selection.h} onChange={(e) => updateSize(selection.w, e.target.value, 'h')} style={numInput} />
          <span style={{ fontSize: '12px', color: '#94a3b8' }}>({selectedPixels.toLocaleString()} px)</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={labelTag}>2. Fill</span>
          {palette.map((c) => {
            const active = tool === 'color' && selectedColor === c.hex;
            return (
              <button
                key={c.hex}
                title={c.name}
                onClick={() => { setSelectedColor(c.hex); setTool('color'); }}
                style={{ width: '22px', height: '22px', borderRadius: '5px', background: c.hex, border: active ? '2px solid #fff' : '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', padding: 0 }}
              />
            );
          })}
          <label style={{ ...btn, background: tool === 'image' ? '#2563eb' : '#334155' }}>
            {fileName ? 'Change Image' : 'Upload Image'}
            <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
          </label>
          <button onClick={() => setTool(tool === 'eraser' ? 'color' : 'eraser')} style={{ ...btn, background: tool === 'eraser' ? '#dc2626' : '#334155' }}>
            Eraser
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button onClick={handlePlaceBlock} disabled={tool === 'eraser'} style={{ ...btn, background: '#16a34a', opacity: tool === 'eraser' ? 0.45 : 1 }}>
            Place Block
          </button>
          <button onClick={handleUndo} disabled={!canUndo} style={{ ...btn, opacity: canUndo ? 1 : 0.45 }}>
            Undo
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '6px' }}>
        <button onClick={() => changeZoom(zoom / 1.4)} style={miniBtn}>−</button>
        <span style={{ minWidth: '48px', textAlign: 'center', fontSize: '12px', fontWeight: 600 }}>{Math.round(zoom * 100)}%</span>
        <button onClick={() => changeZoom(zoom * 1.4)} style={miniBtn}>+</button>
        <button onClick={() => changeZoom(0.75)} style={miniBtn}>Fit</button>
      </div>
    </div>
  );
}

const labelTag = { fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#94a3b8' };
const btn = { background: '#334155', color: '#fff', border: 'none', padding: '7px 12px', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, fontSize: '13px' };
const miniBtn = { background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', padding: '3px 9px', borderRadius: '5px', cursor: 'pointer', fontWeight: 600, fontSize: '12px' };
const numInput = { width: '62px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #475569', background: '#0f172a', color: '#fff', fontSize: '13px', textAlign: 'center' };
Click Commit changes... → Commit changes.

Step 2: Replace app/page.js
Open app/page.js, click the pencil icon, select all (Ctrl+A), delete it, and paste this:

JavaScript
'use client';

import { useEffect, useRef, useState } from 'react';
import GridControls from './components/GridControls';

const PALETTE = [
  { name: 'Red', hex: '#ef4444' },
  { name: 'Orange', hex: '#f97316' },
  { name: 'Amber', hex: '#eab308' },
  { name: 'Lime', hex: '#84cc16' },
  { name: 'Green', hex: '#22c55e' },
  { name: 'Teal', hex: '#14b8a6' },
  { name: 'Cyan', hex: '#06b6d4' },
  { name: 'Blue', hex: '#3b82f6' },
  { name: 'Indigo', hex: '#6366f1' },
  { name: 'Purple', hex: '#a855f7' },
  { name: 'Pink', hex: '#ec4899' },
  { name: 'Black', hex: '#0f172a' },
];

export default function Home() {
  const canvasRef = useRef(null);
  const viewportRef = useRef(null);

  const [zoom, setZoom] = useState(0.75);
  const [panning, setPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0, left: 0, top: 0 });
  const [spaceDown, setSpaceDown] = useState(false);
  const [hovering, setHovering] = useState(false);

  const [selection, setSelection] = useState({ x: 450, y: 450, w: 100, h: 100 });
  const [draggingBox, setDraggingBox] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [hoverCoords, setHoverCoords] = useState({ x: 0, y: 0 });

  const [tool, setTool] = useState('color');
  const [selectedColor, setSelectedColor] = useState(PALETTE[7].hex);
  const [uploadedImg, setUploadedImg] = useState(null);
  const [imgAspect, setImgAspect] = useState(1);
  const [fileName, setFileName] = useState('');
  const [erasingDrag, setErasingDrag] = useState(false);
  const [blocks, setBlocks] = useState([]);

  const pixelsUsed = blocks.reduce((sum, b) => sum + b.w * b.h, 0);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === 'Space' && document.activeElement.tagName !== 'INPUT') {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const toGrid = (clientX, clientY) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(999, Math.floor(((clientX - rect.left) / rect.width) * 1000))),
      y: Math.max(0, Math.min(999, Math.floor(((clientY - rect.top) / rect.height) * 1000))),
    };
  };

  const changeZoom = (nextZoom) => {
    const clamped = Math.max(0.4, Math.min(16, Number(nextZoom.toFixed(2))));
    const vp = viewportRef.current;
    if (!vp) return setZoom(clamped);
    const cx = vp.scrollLeft + vp.clientWidth / 2;
    const cy = vp.scrollTop + vp.clientHeight / 2;
    const ratio = clamped / zoom;
    setZoom(clamped);
    requestAnimationFrame(() => {
      vp.scrollLeft = cx * ratio - vp.clientWidth / 2;
      vp.scrollTop = cy * ratio - vp.clientHeight / 2;
    });
  };

  const fitRatio = (size, aspect) => {
    const s = Math.max(1, Math.min(1000, Number(size) || 1));
    let w = aspect >= 1 ? s : Math.max(1, Math.round(s * aspect));
    let h = aspect >= 1 ? Math.max(1, Math.round(s / aspect)) : s;
    if (w > 1000) { w = 1000; h = Math.max(1, Math.round(1000 / aspect)); }
    if (h > 1000) { h = 1000; w = Math.max(1, Math.round(1000 * aspect)); }
    return { w, h };
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
        setUploadedImg(img);
        setImgAspect(aspect);
        setTool('image');
        const fitted = fitRatio(Math.max(selection.w, selection.h, 50), aspect);
        setSelection((prev) => ({
          ...prev,
          x: Math.min(prev.x, 1000 - fitted.w),
          y: Math.min(prev.y, 1000 - fitted.h),
          w: fitted.w,
          h: fitted.h,
        }));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const updateSize = (newW, newH, axis = 'w') => {
    if (tool === 'image' && uploadedImg) {
      const target = axis === 'h'
        ? Math.max(1, Math.min(1000, Number(newH) || 1)) * imgAspect
        : Math.max(1, Math.min(1000, Number(newW) || 1));
      const fitted = fitRatio(target, imgAspect);
      setSelection((prev) => ({
        ...prev,
        x: Math.min(prev.x, 1000 - fitted.w),
        y: Math.min(prev.y, 1000 - fitted.h),
        w: fitted.w,
        h: fitted.h,
      }));
      return;
    }
    const w = Math.max(1, Math.min(1000, Number(newW) || 1));
    const h = Math.max(1, Math.min(1000, Number(newH) || 1));
    setSelection((prev) => ({ ...prev, x: Math.min(prev.x, 1000 - w), y: Math.min(prev.y, 1000 - h), w, h }));
  };

  const eraseAt = (pt) => {
    setBlocks((prev) => {
      for (let i = prev.length - 1; i >= 0; i--) {
        const b = prev[i];
        if (pt.x >= b.x && pt.x < b.x + b.w && pt.y >= b.y && pt.y < b.y + b.h) {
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
      for (let i = 0; i <= 1000; i += 1) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1000); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1000, i); ctx.stroke();
      }
    }

    blocks.forEach((b) => {
      if (b.tool === 'image' && b.img) ctx.drawImage(b.img, b.x, b.y, b.w, b.h);
      else { ctx.fillStyle = b.color; ctx.fillRect(b.x, b.y, b.w, b.h); }
    });

    if (hovering && tool !== 'eraser') {
      ctx.save();
      if (tool === 'image' && uploadedImg) {
        ctx.globalAlpha = 0.9;
        ctx.drawImage(uploadedImg, selection.x, selection.y, selection.w, selection.h);
      } else {
        ctx.fillStyle = selectedColor;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(selection.x, selection.y, selection.w, selection.h);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(0.6, 2 / zoom);
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.strokeRect(selection.x, selection.y, selection.w, selection.h);
      ctx.restore();
    }

    if (hovering && tool === 'eraser') {
      ctx.save();
      ctx.strokeStyle = '#dc2626';
      ctx.fillStyle = 'rgba(220, 38, 38, 0.2)';
      ctx.lineWidth = Math.max(0.6, 2 / zoom);
      ctx.fillRect(hoverCoords.x, hoverCoords.y, 1, 1);
      ctx.strokeRect(hoverCoords.x, hoverCoords.y, 1, 1);
      ctx.restore();
    }
  }, [zoom, selection, tool, selectedColor, uploadedImg, blocks, hovering, hoverCoords]);

  const onMouseDown = (e) => {
    if (e.button === 2) return;
    const vp = viewportRef.current;
    if (e.button === 1 || spaceDown) {
      setPanning(true);
      setPanStart({ x: e.clientX, y: e.clientY, left: vp.scrollLeft, top: vp.scrollTop });
      return;
    }
    const pt = toGrid(e.clientX, e.clientY);
    if (tool === 'eraser') { setErasingDrag(true); eraseAt(pt); return; }

    const inside = pt.x >= selection.x && pt.x <= selection.x + selection.w && pt.y >= selection.y && pt.y <= selection.y + selection.h;
    const nx = inside ? selection.x : Math.max(0, Math.min(1000 - selection.w, pt.x - Math.floor(selection.w / 2)));
    const ny = inside ? selection.y : Math.max(0, Math.min(1000 - selection.h, pt.y - Math.floor(selection.h / 2)));
    setSelection((prev) => ({ ...prev, x: nx, y: ny }));
    setDraggingBox(true);
    setDragOffset({ x: pt.x - nx, y: pt.y - ny });
  };

  const onMouseMove = (e) => {
    if (panning) {
      viewportRef.current.scrollLeft = panStart.left - (e.clientX - panStart.x);
      viewportRef.current.scrollTop = panStart.top - (e.clientY - panStart.y);
      return;
    }
    const pt = toGrid(e.clientX, e.clientY);
    setHoverCoords(pt);
    if (tool === 'eraser' && erasingDrag) return eraseAt(pt);
    if (draggingBox) {
      setSelection((prev) => ({
        ...prev,
        x: Math.max(0, Math.min(1000 - prev.w, pt.x - dragOffset.x)),
        y: Math.max(0, Math.min(1000 - prev.h, pt.y - dragOffset.y)),
      }));
    }
  };

  const onMouseUp = () => { setPanning(false); setDraggingBox(false); setErasingDrag(false); };

  return (
    <div style={{ minHeight: '100vh', background: '#0b1120', color: '#f8fafc', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px 20px', boxSizing: 'border-box' }}>
      <header style={{ width: '100%', maxWidth: '1120px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 700 }}>The Million Pixel Grid</h1>
          <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#94a3b8' }}>
            {hovering ? `Cursor (${hoverCoords.x}, ${hoverCoords.y}) • ` : ''}Block ({selection.x}, {selection.y}) • Right-click or use Eraser to remove
          </p>
        </div>
        <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '10px', padding: '8px 16px' }}>
          <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#94a3b8' }}>Pixels Used</div>
          <div style={{ fontSize: '16px', fontWeight: 700 }}>{pixelsUsed.toLocaleString()} / 1,000,000</div>
        </div>
      </header>

      <GridControls
        selection={selection}
        updateSize={updateSize}
        palette={PALETTE}
        tool={tool}
        setTool={setTool}
        selectedColor={selectedColor}
        setSelectedColor={setSelectedColor}
        fileName={fileName}
        handleImageUpload={handleImageUpload}
        handlePlaceBlock={() => setBlocks((prev) => [...prev, { id: Date.now(), ...selection, tool, color: selectedColor, img: uploadedImg }])}
        handleUndo={() => setBlocks((prev) => prev.slice(0, -1))}
        canUndo={blocks.length > 0}
        zoom={zoom}
        changeZoom={changeZoom}
      />

      <div
        ref={viewportRef}
        onMouseUp={onMouseUp}
        onMouseLeave={() => { onMouseUp(); setHovering(false); }}
        style={{ width: '100%', maxWidth: '1120px', height: '72vh', overflow: 'auto', background: '#020617', border: '2px solid #334155', borderRadius: '10px', display: 'grid', placeItems: 'center', padding: '24px', boxSizing: 'border-box' }}
      >
        <canvas
          ref={canvasRef}
          width={1000}
          height={1000}
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onContextMenu={(e) => { e.preventDefault(); eraseAt(toGrid(e.clientX, e.clientY)); }}
          style={{ width: `${1000 * zoom}px`, height: `${1000 * zoom}px`, cursor: panning || spaceDown ? 'grab' : tool === 'eraser' ? 'cell' : draggingBox ? 'grabbing' : 'move', display: 'block', boxShadow: '0 0 40px rgba(0,0,0,0.75)', imageRendering: zoom >= 3 ? 'pixelated' : 'auto' }}
        />
      </div>
    </div>
  );
}
