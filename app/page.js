'use client';

import { useEffect, useRef, useState } from 'react';

export default function Home() {
  const canvasRef = useRef(null);
  const [selectedBlock, setSelectedBlock] = useState(null);
  const [hoverCoords, setHoverCoords] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(0.8);

  const demoBlocks = [
    { x: 450, y: 450, w: 100, h: 100, color: '#3b82f6', label: 'YOUR AD HERE' },
    { x: 200, y: 300, w: 60, h: 40, color: '#10b981', label: '10x10 Grid' },
    { x: 650, y: 250, w: 80, h: 80, color: '#f59e0b', label: 'LIVE 24/7' },
  ];

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1000, 1000);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 0.5;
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

    demoBlocks.forEach((b) => {
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
    });

    if (selectedBlock) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.fillRect(selectedBlock.x, selectedBlock.y, 20, 20);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(selectedBlock.x, selectedBlock.y, 20, 20);
    }
  }, [selectedBlock]);

  const handleMouseMove = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / zoom / 10) * 10;
    const y = Math.floor((e.clientY - rect.top) / zoom / 10) * 10;
    if (x >= 0 && x < 1000 && y >= 0 && y < 1000) {
      setHoverCoords({ x, y });
    }
  };

  const handleCanvasClick = () => {
    setSelectedBlock(hoverCoords);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minHeight: '100vh', padding: '20px' }}>
      <header style={{ width: '100%', maxWidth: '1000px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px' }}>Million Pixel Grid</h1>
          <p style={{ margin: '4px 0 0 0', color: '#94a3b8', fontSize: '14px' }}>
            Click any spot on the 1000×1000 grid to select pixels • Cursor: ({hoverCoords.x}, {hoverCoords.y})
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.2).toFixed(1)))} style={btnStyle}>- Zoom</button>
          <span style={{ fontSize: '14px' }}>{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.2).toFixed(1)))} style={btnStyle}>+ Zoom</button>
        </div>
      </header>

      {selectedBlock && (
        <div style={{ background: '#1e293b', border: '1px solid #334155', padding: '12px 20px', borderRadius: '8px', marginBottom: '16px', display: 'flex', gap: '16px', alignItems: 'center' }}>
          <span>Selected Spot: <strong>X: {selectedBlock.x}, Y: {selectedBlock.y}</strong> (20×20 block = 400 pixels)</span>
          <button onClick={() => alert('Payments coming in Phase 2!')} style={{ ...btnStyle, background: '#2563eb' }}>
            Buy This Spot →
          </button>
        </div>
      )}

      <div style={{ overflow: 'auto', maxWidth: '100%', border: '4px solid #334155', borderRadius: '4px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5)' }}>
        <canvas
          ref={canvasRef}
          width={1000}
          height={1000}
          onMouseMove={handleMouseMove}
          onClick={handleCanvasClick}
          style={{
            width: `${1000 * zoom}px`,
            height: `${1000 * zoom}px`,
            cursor: 'crosshair',
            display: 'block'
          }}
        />
      </div>
    </div>
  );
}

const btnStyle = {
  background: '#334155',
  color: '#fff',
  border: 'none',
  padding: '8px 14px',
  borderRadius: '6px',
  cursor: 'pointer',
  fontWeight: 'bold'
};
