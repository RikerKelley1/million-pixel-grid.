'use client';

import React, { useEffect, useRef, useState } from 'react';

const GRID_SIZE = 1000;
const MAX_ZOOM = 10; // 1000% max zoom
const MIN_PRICE = 0.5;
const MAX_PRICE = 1000000; // $1,000,000 max
const PALETTE = [
  '#dc2626', '#ef4444', '#f87171', '#fca5a5', '#ea580c', '#f97316', '#fb923c', '#f59e0b', '#eab308', '#facc15',
  '#84cc16', '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6', '#2563eb', '#6366f1', '#8b5cf6',
  '#a855f7', '#d946ef', '#ec4899', '#f43f5e', '#9ca3af', '#6b7280', '#4b5563', '#374151', '#1f2937', '#111827',
];

export default function MillionPixelGridPage() {
  const [blocks, setBlocks] = useState([]);
  const [stagedBlocks, setStagedBlocks] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [cursorCoords, setCursorCoords] = useState(null);

  // 'box' = block selection & multi-block placement | 'draw' = freehand pixel art brush | 'pan' = grab & scroll grid
  const [toolMode, setToolMode] = useState('box');
  const [brushSize, setBrushSize] = useState(2);

  const [box, setBox] = useState({ x: 100, y: 100, w: 100, h: 100 });
  const [selectedColor, setSelectedColor] = useState(PALETTE[16]);
  const [mode, setMode] = useState('color');
  const [imageData, setImageData] = useState('');
  const [imageAspect, setImageAspect] = useState(1); // width / height
  const [baseImageSize, setBaseImageSize] = useState({ w: 100, h: 100 });
  const [imageScale, setImageScale] = useState(1);
  const [eraserActive, setEraserActive] = useState(false);

  const [drawnPixels, setDrawnPixels] = useState({});
  const drawnPixelsRef = useRef({});
  drawnPixelsRef.current = drawnPixels;

  const [zoom, setZoom] = useState(0.75);
  const zoomRef = useRef(0.75);
  zoomRef.current = zoom;

  const pendingScrollRef = useRef(null);
  const gridContainerRef = useRef(null);
  const canvasRef = useRef(null);
  const imageCacheRef = useRef(new Map());
  const isPaintingRef = useRef(false);
  const isDraggingBoxRef = useRef(false);
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ clientX: 0, clientY: 0, scrollLeft: 0, scrollTop: 0 });
  const boxDragSizeRef = useRef({ w: 100, h: 100 });
  const lastCellRef = useRef(null);

  const loadBlocks = async () => {
    try {
      setErrorMsg('');
      const res = await fetch('/api/blocks', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load blocks');
      setBlocks(Array.isArray(data.blocks) ? data.blocks : []);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  useEffect(() => {
    loadBlocks();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paid = params.get('paid');
    const sessionId = params.get('session_id');
    if (paid === '1') {
      const pendingRaw = sessionStorage.getItem('pending_pixel_block');
      if (pendingRaw) {
        (async () => {
          try {
            setLoading(true);
            const pending = JSON.parse(pendingRaw);
            const itemsToSave = Array.isArray(pending.items) ? pending.items : [pending];
            for (const item of itemsToSave) {
              const res = await fetch('/api/blocks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...item, stripeSessionId: sessionId }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Could not save purchased pixels');
            }
            sessionStorage.removeItem('pending_pixel_block');
            setStagedBlocks([]);
            setDrawnPixels({});
            setStatusMsg('Payment confirmed! Your pixels are now permanently locked on the grid.');
            await loadBlocks();
          } catch (err) {
            setErrorMsg(err.message);
          } finally {
            setLoading(false);
            window.history.replaceState({}, '', window.location.pathname);
          }
        })();
      }
    } else if (params.get('canceled') === '1') {
      sessionStorage.removeItem('pending_pixel_block');
      setStatusMsg('Checkout canceled. No pixels were locked.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const pending = pendingScrollRef.current;
    const container = gridContainerRef.current;
    if (!pending || !container) return;
    pendingScrollRef.current = null;

    container.scrollLeft = Math.max(0, pending.nextScrollLeft);
    container.scrollTop = Math.max(0, pending.nextScrollTop);
  }, [zoom]);

  useEffect(() => {
    const container = gridContainerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const onWheel = (e) => {
      e.preventDefault();
      const oldZoom = zoomRef.current;
      const step = 0.035;
      const delta = e.deltaY < 0 ? step : -step;
      const nextZoom = Math.max(0.25, Math.min(MAX_ZOOM, Number((oldZoom + delta).toFixed(3))));
      if (nextZoom === oldZoom) return;

      const cRect = canvas.getBoundingClientRect();
      const vRect = container.getBoundingClientRect();

      const cursorInViewX = e.clientX - vRect.left;
      const cursorInViewY = e.clientY - vRect.top;

      const contentX = container.scrollLeft + cursorInViewX;
      const contentY = container.scrollTop + cursorInViewY;

      const canvasLeftInContent = cRect.left - vRect.left + container.scrollLeft;
      const canvasTopInContent = cRect.top - vRect.top + container.scrollTop;

      const relCanvasX = contentX - canvasLeftInContent;
      const relCanvasY = contentY - canvasTopInContent;

      const scaleRatio = nextZoom / oldZoom;
      const nextRelCanvasX = relCanvasX * scaleRatio;
      const nextRelCanvasY = relCanvasY * scaleRatio;

      const nextContentX = canvasLeftInContent + nextRelCanvasX;
      const nextContentY = canvasTopInContent + nextRelCanvasY;

      pendingScrollRef.current = {
        nextScrollLeft: nextContentX - cursorInViewX,
        nextScrollTop: nextContentY - cursorInViewY,
      };

      setZoom(nextZoom);
      zoomRef.current = nextZoom;
    };

    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, []);

  const rectsOverlap = (a, b) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  const pointInRect = (px, py, r) =>
    px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;

  const isBlockOverlapping = (x, y, w, h, extraList = []) => {
    const candidate = { x, y, w, h };
    return (
      blocks.some((b) => rectsOverlap(candidate, b)) ||
      extraList.some((s) => rectsOverlap(candidate, s))
    );
  };

  const getDrawnBounds = (pxMap = drawnPixelsRef.current) => {
    const keys = Object.keys(pxMap);
    if (keys.length === 0) return null;

    let minX = GRID_SIZE - 1;
    let minY = GRID_SIZE - 1;
    let maxX = 0;
    let maxY = 0;

    for (const key of keys) {
      const [pxStr, pyStr] = key.split(',');
      const px = Number(pxStr);
      const py = Number(pyStr);
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }

    return {
      x: minX,
      y: minY,
      w: maxX - minX + 1,
      h: maxY - minY + 1,
      pixelCount: keys.length,
    };
  };

  const buildPixelArtPng = (bounds, pxMap) => {
    const offscreen = document.createElement('canvas');
    offscreen.width = bounds.w;
    offscreen.height = bounds.h;
    const octx = offscreen.getContext('2d');
    octx.imageSmoothingEnabled = false;
    octx.clearRect(0, 0, bounds.w, bounds.h);

    for (const [key, hex] of Object.entries(pxMap)) {
      const [pxStr, pyStr] = key.split(',');
      const px = Number(pxStr);
      const py = Number(pyStr);
      octx.fillStyle = hex;
      octx.fillRect(px - bounds.x, py - bounds.y, 1, 1);
    }

    return offscreen.toDataURL('image/png');
  };

  const hasDrawnOverlap = (pxMap = drawnPixelsRef.current) =>
    Object.keys(pxMap).some((key) => {
      const [pxStr, pyStr] = key.split(',');
      return isBlockOverlapping(Number(pxStr), Number(pyStr), 1, 1);
    });

  const getCachedImage = (src, key) => {
    if (!src) return null;
    let img = imageCacheRef.current.get(key);
    if (!img || img.src !== src) {
      img = new Image();
      img.src = src;
      img.onload = () => {
        setBlocks((prev) => [...prev]);
      };
      imageCacheRef.current.set(key, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  };

  const drawSingleBlock = (ctx, b, cacheKeyPrefix = 'db') => {
    const bx = Math.round(b.x);
    const by = Math.round(b.y);
    const bw = Math.round(b.w);
    const bh = Math.round(b.h);
    const imgSrc = b.image_data || b.imageData;

    if (b.mode === 'image' && imgSrc) {
      const img = getCachedImage(imgSrc, `${cacheKeyPrefix}-${b.id || `${bx}-${by}-${bw}-${bh}`}`);
      if (img) {
        ctx.drawImage(img, bx, by, bw, bh);
      } else {
        ctx.fillStyle = b.color || '#64748b';
        ctx.fillRect(bx, by, bw, bh);
      }
    } else {
      ctx.fillStyle = b.color || '#3b82f6';
      ctx.fillRect(bx, by, bw, bh);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, GRID_SIZE, GRID_SIZE);

    for (const b of blocks) {
      drawSingleBlock(ctx, b, 'locked');
    }

    for (const sb of stagedBlocks) {
      drawSingleBlock(ctx, sb, 'staged');
      ctx.save();
      ctx.lineWidth = Math.max(1, 1.5 / zoom);
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.strokeStyle = '#38bdf8';
      ctx.strokeRect(sb.x, sb.y, sb.w, sb.h);
      ctx.restore();
    }

    if (toolMode === 'draw') {
      for (const [key, hex] of Object.entries(drawnPixels)) {
        const [pxStr, pyStr] = key.split(',');
        const px = Number(pxStr);
        const py = Number(pyStr);
        ctx.fillStyle = hex;
        ctx.fillRect(px, py, 1, 1);
        if (isBlockOverlapping(px, py, 1, 1)) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
          ctx.fillRect(px, py, 1, 1);
        }
      }

      const bounds = getDrawnBounds(drawnPixels);
      if (bounds) {
        const overlap = hasDrawnOverlap(drawnPixels);
        ctx.save();
        ctx.lineWidth = Math.max(1, 1.5 / zoom);
        ctx.setLineDash([3 / zoom, 2 / zoom]);
        ctx.strokeStyle = overlap ? '#facc15' : '#22c55e';
        ctx.strokeRect(bounds.x, bounds.y, bounds.w, bounds.h);
        ctx.restore();
      }
    } else if (toolMode === 'box' && !eraserActive) {
      const overlap = isBlockOverlapping(box.x, box.y, box.w, box.h, stagedBlocks);
      if (mode === 'image' && imageData) {
        const preview = getCachedImage(imageData, 'upload-preview');
        if (preview) {
          ctx.drawImage(preview, box.x, box.y, box.w, box.h);
        } else {
          ctx.save();
          ctx.fillStyle = '#38bdf8';
          ctx.globalAlpha = 0.25;
          ctx.fillRect(box.x, box.y, box.w, box.h);
          ctx.restore();
        }
      } else {
        ctx.save();
        ctx.fillStyle = selectedColor;
        ctx.globalAlpha = 0.65;
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.restore();
      }

      ctx.save();
      ctx.lineWidth = Math.max(1, 2 / zoom);
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.strokeStyle = overlap ? '#facc15' : '#ef4444';
      ctx.strokeRect(box.x, box.y, box.w, box.h);
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = Math.min(0.12, 0.6 / zoom);
    ctx.beginPath();
    for (let i = 0; i <= GRID_SIZE; i += 10) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i, GRID_SIZE);
      ctx.moveTo(0, i);
      ctx.lineTo(GRID_SIZE, i);
    }
    ctx.stroke();

    if (zoom >= 2) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.lineWidth = Math.min(0.06, 0.35 / zoom);
      ctx.beginPath();
      for (let i = 0; i <= GRID_SIZE; i++) {
        ctx.moveTo(i, 0);
        ctx.lineTo(i, GRID_SIZE);
        ctx.moveTo(0, i);
        ctx.lineTo(GRID_SIZE, i);
      }
      ctx.stroke();
    }
    ctx.restore();
  }, [blocks, stagedBlocks, box, selectedColor, mode, imageData, zoom, toolMode, drawnPixels, eraserActive]);

  const getSnappedGridCoords = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = GRID_SIZE / rect.width;
    const scaleY = GRID_SIZE / rect.height;
    const gx = Math.floor((e.clientX - rect.left) * scaleX);
    const gy = Math.floor((e.clientY - rect.top) * scaleY);
    return {
      x: Math.max(0, Math.min(GRID_SIZE - 1, gx)),
      y: Math.max(0, Math.min(GRID_SIZE - 1, gy)),
    };
  };

  const stampBrushAt = (nextMap, cx, cy, size, colorOrNull) => {
    const halfBefore = Math.floor((size - 1) / 2);
    const halfAfter = Math.floor(size / 2);
    const startX = Math.max(0, cx - halfBefore);
    const endX = Math.min(GRID_SIZE - 1, cx + halfAfter);
    const startY = Math.max(0, cy - halfBefore);
    const endY = Math.min(GRID_SIZE - 1, cy + halfAfter);

    for (let py = startY; py <= endY; py++) {
      for (let px = startX; px <= endX; px++) {
        const key = `${px},${py}`;
        if (colorOrNull) {
          nextMap[key] = colorOrNull;
        } else {
          delete nextMap[key];
        }
      }
    }
  };

  const paintStroke = (from, to, size, colorOrNull) => {
    let x0 = from.x;
    let y0 = from.y;
    const x1 = to.x;
    const y1 = to.y;

    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    setDrawnPixels((prev) => {
      const next = { ...prev };
      while (true) {
        stampBrushAt(next, x0, y0, size, colorOrNull);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          x0 += sx;
        }
        if (e2 < dx) {
          err += dx;
          y0 += sy;
        }
      }
      return next;
    });
  };

  const commitBoxAt = (x, y, w, h) => {
    const clampedW = Math.min(w, GRID_SIZE - x);
    const clampedH = Math.min(h, GRID_SIZE - y);
    if (isBlockOverlapping(x, y, clampedW, clampedH, stagedBlocks)) {
      setErrorMsg('Cannot place block here because it overlaps an existing or placed block.');
      return;
    }
    const placedBlock = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      x,
      y,
      w: clampedW,
      h: clampedH,
      mode,
      color: selectedColor,
      imageData: mode === 'image' ? imageData : null,
    };
    setStagedBlocks((prev) => [...prev, placedBlock]);
  };

  const handleCanvasMouseDown = (e) => {
    if (e.button !== 0) return;
    setErrorMsg('');

    if (toolMode === 'pan') {
      const container = gridContainerRef.current;
      if (!container) return;
      isPanningRef.current = true;
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        scrollLeft: container.scrollLeft,
        scrollTop: container.scrollTop,
      };
      return;
    }

    const { x, y } = getSnappedGridCoords(e);
    setCursorCoords({ x, y });

    if (toolMode === 'draw') {
      isPaintingRef.current = true;
      lastCellRef.current = { x, y };
      const strokeValue = eraserActive ? null : selectedColor;
      paintStroke({ x, y }, { x, y }, brushSize, strokeValue);
      return;
    }

    if (eraserActive) {
      const hitStagedIndex = [...stagedBlocks]
        .reverse()
        .findIndex((sb) => pointInRect(x, y, sb));
      if (hitStagedIndex !== -1) {
        const actualIndex = stagedBlocks.length - 1 - hitStagedIndex;
        setStagedBlocks((prev) => prev.filter((_, idx) => idx !== actualIndex));
        return;
      }
      const hitPermanent = blocks.some((b) => pointInRect(x, y, b));
      if (hitPermanent) {
        setErrorMsg('Purchased blocks are permanently locked and cannot be erased.');
      }
      return;
    }

    isDraggingBoxRef.current = true;
    boxDragSizeRef.current = { w: box.w, h: box.h };
    const clampedW = Math.min(box.w, GRID_SIZE - x);
    const clampedH = Math.min(box.h, GRID_SIZE - y);
    setBox({ x, y, w: clampedW, h: clampedH });
  };

  const handleCanvasMouseMove = (e) => {
    const pt = getSnappedGridCoords(e);
    setCursorCoords(pt);

    if (toolMode === 'pan' && isPanningRef.current) {
      const container = gridContainerRef.current;
      if (!container) return;
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      container.scrollLeft = Math.max(0, panStartRef.current.scrollLeft - dx);
      container.scrollTop = Math.max(0, panStartRef.current.scrollTop - dy);
      return;
    }

    if (toolMode === 'draw' && isPaintingRef.current) {
      const startPt = lastCellRef.current || pt;
      const strokeValue = eraserActive ? null : selectedColor;
      paintStroke(startPt, pt, brushSize, strokeValue);
      lastCellRef.current = pt;
      return;
    }

    if (toolMode === 'box' && isDraggingBoxRef.current) {
      const clampedW = Math.min(boxDragSizeRef.current.w, GRID_SIZE - pt.x);
      const clampedH = Math.min(boxDragSizeRef.current.h, GRID_SIZE - pt.y);
      setBox({ x: pt.x, y: pt.y, w: clampedW, h: clampedH });
    }
  };

  useEffect(() => {
    const stopInteractions = () => {
      if (isDraggingBoxRef.current) {
        isDraggingBoxRef.current = false;
        setBox((currentBox) => {
          commitBoxAt(currentBox.x, currentBox.y, currentBox.w, currentBox.h);
          return currentBox;
        });
      }
      isPaintingRef.current = false;
      isPanningRef.current = false;
      lastCellRef.current = null;
    };
    window.addEventListener('mouseup', stopInteractions);
    return () => window.removeEventListener('mouseup', stopInteractions);
  });

  // Automatically compute clean, distortion-free dimensions matching the uploaded image's aspect ratio
  const applyScaledImageDimensions = (aspect, baseW, baseH, scale) => {
    const rawW = Math.max(1, Math.round(baseW * scale));
    const rawH = Math.max(1, Math.round(baseH * scale));
    const maxDim = Math.max(rawW, rawH);
    const clampFactor = maxDim > GRID_SIZE ? GRID_SIZE / maxDim : 1;
    const nextW = Math.max(1, Math.round(rawW * clampFactor));
    const nextH = Math.max(1, Math.round(rawH * clampFactor));

    setBox((prev) => ({
      x: Math.max(0, Math.min(GRID_SIZE - nextW, prev.x)),
      y: Math.max(0, Math.min(GRID_SIZE - nextH, prev.y)),
      w: nextW,
      h: nextH,
    }));
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const probe = new Image();
      probe.onload = () => {
        const natW = probe.naturalWidth || 100;
        const natH = probe.naturalHeight || 100;
        const ratio = natW / natH;

        // Default auto-fit size (~100px on longest side) with zero aspect distortion
        const fitMax = 100;
        const initW = ratio >= 1 ? fitMax : Math.max(1, Math.round(fitMax * ratio));
        const initH = ratio >= 1 ? Math.max(1, Math.round(fitMax / ratio)) : fitMax;

        imageCacheRef.current.set('upload-preview', probe);
        setImageData(dataUrl);
        setImageAspect(ratio);
        setBaseImageSize({ w: initW, h: initH });
        setImageScale(1);
        setMode('image');
        setToolMode('box');
        setEraserActive(false);

        setBox((prev) => ({
          x: Math.max(0, Math.min(GRID_SIZE - initW, prev.x)),
          y: Math.max(0, Math.min(GRID_SIZE - initH, prev.y)),
          w: initW,
          h: initH,
        }));
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleScaleChange = (nextScale) => {
    const clampedScale = Math.max(0.25, Math.min(8, Number(nextScale) || 1));
    setImageScale(clampedScale);
    if (mode === 'image' && imageData) {
      applyScaledImageDimensions(imageAspect, baseImageSize.w, baseImageSize.h, clampedScale);
    }
  };

  const handleDimensionInput = (axis, rawValue) => {
    const val = Math.max(1, Math.min(GRID_SIZE, Number(rawValue) || 1));
    if (mode === 'image' && imageData) {
      // Keep aspect ratio locked when adjusting width or height
      const nextW = axis === 'w' ? val : Math.max(1, Math.min(GRID_SIZE, Math.round(val * imageAspect)));
      const nextH = axis === 'h' ? val : Math.max(1, Math.min(GRID_SIZE, Math.round(val / imageAspect)));
      setBox((prev) => ({
        x: Math.max(0, Math.min(GRID_SIZE - nextW, prev.x)),
        y: Math.max(0, Math.min(GRID_SIZE - nextH, prev.y)),
        w: nextW,
        h: nextH,
      }));
    } else {
      setBox((prev) => ({
        ...prev,
        [axis]: val,
      }));
    }
  };

  const handleBuyAndLock = async () => {
    try {
      setErrorMsg('');
      setStatusMsg('');

      let items;
      let totalPixelsForCheckout;

      if (toolMode === 'draw') {
        const bounds = getDrawnBounds(drawnPixels);
        if (!bounds) {
          setErrorMsg('Draw some pixels on the canvas first before buying.');
          return;
        }
        if (hasDrawnOverlap(drawnPixels)) {
          setErrorMsg('One or more of your drawn pixels overlap already-locked pixels.');
          return;
        }
        const artPng = buildPixelArtPng(bounds, drawnPixels);
        items = [
          {
            x: bounds.x,
            y: bounds.y,
            w: bounds.w,
            h: bounds.h,
            mode: 'image',
            color: selectedColor,
            imageData: artPng,
          },
        ];
        totalPixelsForCheckout = bounds.w * bounds.h;
      } else if (stagedBlocks.length > 0) {
        for (const sb of stagedBlocks) {
          if (isBlockOverlapping(sb.x, sb.y, sb.w, sb.h)) {
            setErrorMsg('One of your placed blocks overlaps already-locked pixels.');
            return;
          }
        }
        items = stagedBlocks.map(({ id, ...rest }) => rest);
        totalPixelsForCheckout = items.reduce((sum, item) => sum + item.w * item.h, 0);
      } else {
        if (isBlockOverlapping(box.x, box.y, box.w, box.h)) {
          setErrorMsg('Selected area overlaps already-locked pixels.');
          return;
        }
        items = [
          {
            x: box.x,
            y: box.y,
            w: box.w,
            h: box.h,
            mode,
            color: selectedColor,
            imageData: mode === 'image' ? imageData : null,
          },
        ];
        totalPixelsForCheckout = box.w * box.h;
      }

      setLoading(true);
      sessionStorage.setItem('pending_pixel_block', JSON.stringify({ items }));

      const primary = items[0];
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...primary,
          w: totalPixelsForCheckout,
          h: 1,
          items,
          origin: window.location.origin,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Checkout failed');
      window.location.href = data.url;
    } catch (err) {
      setErrorMsg(err.message);
      setLoading(false);
    }
  };

  const lockedPixels = blocks.reduce((sum, b) => sum + Number(b.w || 0) * Number(b.h || 0), 0);
  const stagedPixels = stagedBlocks.reduce((sum, b) => sum + Number(b.w || 0) * Number(b.h || 0), 0);
  const drawBounds = getDrawnBounds(drawnPixels);

  const activePixelCount =
    toolMode === 'draw'
      ? drawBounds
        ? drawBounds.w * drawBounds.h
        : 0
      : stagedBlocks.length > 0
        ? stagedPixels
        : box.w * box.h;

  const priceDollars =
    activePixelCount > 0
      ? Math.min(MAX_PRICE, Math.max(MIN_PRICE, activePixelCount * 1)).toFixed(2)
      : '0.00';

  const canvasCursor =
    toolMode === 'pan'
      ? isPanningRef.current
        ? 'grabbing'
        : 'grab'
      : toolMode === 'draw'
        ? 'crosshair'
        : 'pointer';

  return (
    <div style={{ minHeight: '100vh', background: '#0b1120', color: '#f8fafc', padding: '20px', fontFamily: 'sans-serif' }}>
      <div style={{ maxWidth: '1120px', margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '12px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '24px' }}>The Million Pixel Grid</h1>
            <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: '13px' }}>
              {toolMode === 'pan'
                ? `Click & drag to pan across the grid • Scroll/pinch up to ${MAX_ZOOM * 100}% at cursor`
                : toolMode === 'draw'
                  ? `Hold left-click & drag to paint (${brushSize}px brush) • Scroll/pinch up to ${MAX_ZOOM * 100}% at cursor`
                  : `Drag or click on the snapped grid to place blocks • Scroll/pinch up to ${MAX_ZOOM * 100}% at cursor`}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <div style={{ background: '#1e293b', padding: '10px 14px', borderRadius: '8px', textAlign: 'right', minWidth: '124px' }}>
              <div style={{ fontSize: '10px', color: '#94a3b8', letterSpacing: '0.05em' }}>CURSOR COORDS</div>
              <div style={{ fontSize: '15px', fontWeight: 'bold', fontVariantNumeric: 'tabular-nums' }}>
                {cursorCoords ? `(${cursorCoords.x}, ${cursorCoords.y})` : '---, ---'}
              </div>
            </div>
            <div style={{ background: '#1e293b', padding: '10px 16px', borderRadius: '8px', textAlign: 'right' }}>
              <div style={{ fontSize: '10px', color: '#94a3b8', letterSpacing: '0.05em' }}>LOCKED PIXELS</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold' }}>
                {lockedPixels.toLocaleString()} / 1,000,000
              </div>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div style={{ background: '#450a0a', border: '1px solid #ef4444', color: '#fecaca', padding: '10px 14px', borderRadius: '8px', marginBottom: '12px' }}>
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div style={{ background: '#052e16', border: '1px solid #22c55e', color: '#bbf7d0', padding: '10px 14px', borderRadius: '8px', marginBottom: '12px' }}>
            {statusMsg}
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', background: '#1e293b', padding: '12px', borderRadius: '10px', marginBottom: '12px' }}>
          <div
            role="group"
            aria-label="Toggle placement mode"
            style={{
              display: 'inline-flex',
              background: '#0f172a',
              padding: '3px',
              borderRadius: '8px',
              border: '1px solid #475569',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setToolMode('box');
                setEraserActive(false);
              }}
              style={{
                padding: '5px 10px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 'bold',
                background: toolMode === 'box' ? '#3b82f6' : 'transparent',
                color: toolMode === 'box' ? '#ffffff' : '#94a3b8',
              }}
            >
              ▭ Block Select
            </button>
            <button
              type="button"
              onClick={() => {
                setToolMode('draw');
                setEraserActive(false);
              }}
              style={{
                padding: '5px 10px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 'bold',
                background: toolMode === 'draw' ? '#3b82f6' : 'transparent',
                color: toolMode === 'draw' ? '#ffffff' : '#94a3b8',
              }}
            >
              ✎ Draw Pixels
            </button>
            <button
              type="button"
              onClick={() => {
                setToolMode('pan');
                setEraserActive(false);
              }}
              style={{
                padding: '5px 10px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 'bold',
                background: toolMode === 'pan' ? '#3b82f6' : 'transparent',
                color: toolMode === 'pan' ? '#ffffff' : '#94a3b8',
              }}
            >
              ✋ Grab / Pan
            </button>
          </div>

          {toolMode === 'box' && (
            <>
              <input
                type="number"
                min={1}
                max={1000}
                value={box.w}
                onChange={(e) => handleDimensionInput('w', e.target.value)}
                style={{ width: '64px', padding: '6px', borderRadius: '6px', border: '1px solid #475569', background: '#0f172a', color: '#fff' }}
              />
              <span>×</span>
              <input
                type="number"
                min={1}
                max={1000}
                value={box.h}
                onChange={(e) => handleDimensionInput('h', e.target.value)}
                style={{ width: '64px', padding: '6px', borderRadius: '6px', border: '1px solid #475569', background: '#0f172a', color: '#fff' }}
              />
              {mode === 'image' && imageData && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#0f172a', padding: '4px 8px', borderRadius: '6px', border: '1px solid #475569', fontSize: '12px' }}>
                  <span>Scale:</span>
                  <input
                    type="range"
                    min={0.5}
                    max={6}
                    step={0.25}
                    value={imageScale}
                    onChange={(e) => handleScaleChange(e.target.value)}
                    style={{ width: '72px', cursor: 'pointer' }}
                  />
                  <span>{imageScale}×</span>
                  {[1, 2, 4].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleScaleChange(preset)}
                      style={{
                        padding: '2px 6px',
                        borderRadius: '4px',
                        border: '1px solid #475569',
                        background: imageScale === preset ? '#3b82f6' : '#1e293b',
                        color: '#fff',
                        cursor: 'pointer',
                        fontSize: '11px',
                      }}
                    >
                      {preset}×
                    </button>
                  ))}
                </div>
              )}
              {stagedBlocks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStagedBlocks([])}
                  style={{
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: '1px solid #475569',
                    background: '#0f172a',
                    color: '#e2e8f0',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  Clear ({stagedBlocks.length})
                </button>
              )}
            </>
          )}

          {toolMode === 'draw' && (
            <>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#e2e8f0' }}>
                <span>Brush:</span>
                <input
                  type="range"
                  min={1}
                  max={25}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value) || 1)}
                  style={{ width: '76px', cursor: 'pointer' }}
                />
                <span>{brushSize}px</span>
              </label>
              <button
                type="button"
                onClick={() => setDrawnPixels({})}
                style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #475569', background: '#0f172a', color: '#e2e8f0', cursor: 'pointer', fontSize: '12px' }}
              >
                Clear ({Object.keys(drawnPixels).length} px)
              </button>
            </>
          )}

          <span style={{ fontSize: '12px', color: '#94a3b8' }}>
            ({activePixelCount.toLocaleString()} px • ${priceDollars})
          </span>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(15, 16px)', gap: '3px' }}>
            {PALETTE.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  setSelectedColor(hex);
                  setEraserActive(false);
                  if (toolMode === 'box') setMode('color');
                }}
                style={{
                  width: '16px',
                  height: '16px',
                  background: hex,
                  border: selectedColor === hex && !eraserActive ? '2px solid #fff' : '1px solid rgba(255,255,255,0.2)',
                  borderRadius: '3px',
                  cursor: 'pointer',
                  padding: 0,
                }}
              />
            ))}
          </div>

          <label style={{ padding: '7px 12px', background: '#334155', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' }}>
            Upload Image
            <input type="file" accept="image/png,image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
          </label>

          <button
            type="button"
            onClick={() => setEraserActive((prev) => !prev)}
            style={{
              padding: '7px 12px',
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: eraserActive ? '#ef4444' : '#334155',
              color: '#fff',
            }}
          >
            Eraser
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleBuyAndLock}
            style={{
              marginLeft: 'auto',
              padding: '8px 16px',
              borderRadius: '6px',
              border: 'none',
              cursor: loading ? 'not-allowed' : 'pointer',
              background: '#22c55e',
              color: '#052e16',
              fontWeight: 'bold',
            }}
          >
            {loading ? 'Processing...' : `Buy & Lock ($${priceDollars})`}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginBottom: '8px' }}>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.1).toFixed(2))))}>-</button>
          <span style={{ fontSize: '13px', padding: '0 6px' }}>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.1).toFixed(2))))}>+</button>
          <button type="button" onClick={() => setZoom(0.75)}>Fit</button>
        </div>

        <div
          ref={gridContainerRef}
          style={{
            overflow: 'auto',
            maxHeight: '72vh',
            background: '#020617',
            padding: '24px',
            borderRadius: '10px',
            border: '1px solid #1e293b',
          }}
        >
          <canvas
            ref={canvasRef}
            width={GRID_SIZE}
            height={GRID_SIZE}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => setCursorCoords(null)}
            style={{
              width: `${GRID_SIZE * zoom}px`,
              height: `${GRID_SIZE * zoom}px`,
              margin: '0 auto',
              imageRendering: 'pixelated',
              cursor: canvasCursor,
              display: 'block',
            }}
          />
        </div>
      </div>
    </div>
  );
}
