'use client';

import { useEffect, useRef, useState } from 'react';

// Fixed palette so colors are consistent and reusable
const COLOR_PALETTE = [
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

  // Camera & zoom state
  const [zoom, setZoom] = useState(0.75);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
  const [spacePressed, setSpacePressed] = useState(false);
  const [isHoveringGrid, setIsHoveringGrid] = useState(false);

  // Selection box state
  const [selection, setSelection] = useState({ x: 450, y: 450, w: 100, h: 100 });
  const [isDraggingBox, setIsDraggingBox] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [hoverCoords, setHoverCoords] = useState({ x: 0, y: 0 });

  // Tool & customization state: 'color' | 'image' | 'eraser'
  const [tool, setTool] = useState('color');
  const [selectedColor, setSelectedColor] = useState(COLOR_PALETTE[7].hex); // Blue
  const [uploadedImg, setUploadedImg] = useState(null);
  const [imgAspect, setImgAspect] = useState(1); // width / height
  const [fileName, setFileName] = useState('');
  const [isErasingDrag, setIsErasingDrag] = useState(false);

  // Placed blocks
  const [placedBlocks, setPlacedBlocks] = useState([]);

  const pixelsUsed = placedBlocks.reduce((sum, b) => sum + b.w * b.h, 0);

  // Track Spacebar for panning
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

  // Convert pointer event to 0..999 grid coordinate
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

  // Smooth zoom centered on viewport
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

  // Fit dimensions to image's natural aspect ratio so no extra empty pixels are counted
  const fitToAspectRatio = (baseSize, aspect) => {
    const safeSize = Math.max(1, Math.min(1000, Number(baseSize) || 1));
    let w = safeSize;
    let h = safeSize;

    if (aspect >= 1) {
      w = safeSize;
      h = Math.max(1, Math.round(safeSize / aspect));
    } else {
      h = safeSize;
      w = Math.max(1, Math.round(safeSize * aspect));
    }

    if (w > 1000) {
      w = 1000;
      h = Math.max(1, Math.round(1000 / aspect));
    }
    if (h > 1000) {
      h = 1000;
      w = Math.max(1, Math.round(1000 * aspect));
    }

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

        // Automatically adjust selection box to match image proportions
        const currentMax = Math.max(selection.w, selection.h, 50);
        const fitted = fitToAspectRatio(currentMax, aspect);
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

  const updateSize = (newW, newH, changedAxis = 'w') => {
    if (tool === 'image' && uploadedImg) {
      const target = changedAxis === 'h'
        ? Math.max(1, Math.min(1000, Number(newH) || 1)) * imgAspect
        : Math.max(1, Math.min(1000, Number(newW) || 1));
      const fitted = fitToAspectRatio(target, imgAspect);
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
    setSelection((prev) => ({
      ...prev,
      x: Math.min(prev.x, 1000 - w),
      y: Math.min(prev.y, 1000 - h),
      w,
      h,
    }));
  };

  // Erase block under a grid point
  const eraseAtPoint = (pt) => {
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

  // Render the 1000x1000 canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1000, 1000);

    // Subtle grid lines when zoomed in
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
      if (b.tool === 'image' && b.img) {
        ctx.drawImage(b.img, b.x, b.y, b.w, b.h);
      } else {
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
      }
    });

    // Only show placement preview while cursor is on the grid and not using eraser
    if (isHoveringGrid && tool !== 'eraser') {
      ctx.save();
      if (tool === 'image' && uploadedImg) {
        ctx.globalAlpha = 0.9;
        ctx.drawImage(uploadedImg, selection.x, selection.y, selection.w, selection.h);
      } else {
        ctx.fillStyle = selectedColor;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(selection.x, selection.y
