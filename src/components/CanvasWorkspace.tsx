import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type {
  AlignMode,
  DocumentConfig,
  Layer,
  SmartGuide,
  ThermalPreviewSettings,
  ToolType,
} from '../types/editor';
import {
  formatUnit,
  inToScreenPx,
  MM_PER_INCH,
  roundTo,
  screenPxToIn,
} from '../utils/units';
import { LayerRenderer } from './LayerRenderer';
import { HorizontalRuler, VerticalRuler } from './Rulers';
import { renderDocumentToCanvas } from '../utils/canvasRenderer';

type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DragState {
  mode: 'move' | 'resize' | 'rotate' | 'pan' | 'marquee';
  startClientX: number;
  startClientY: number;
  initialPan?: { x: number; y: number };
  initialLayers?: Record<string, { x: number; y: number; width: number; height: number; rotation: number }>;
  handle?: HandleId;
  activeId?: string;
  centerClientX?: number;
  centerClientY?: number;
  marqueeStart?: { x: number; y: number };
  marqueeCurrent?: { x: number; y: number };
  didMove: boolean;
}

interface CanvasWorkspaceProps {
  doc: DocumentConfig;
  layers: Layer[];
  selectedIds: string[];
  activeTool: ToolType;
  zoom: number;
  pan: { x: number; y: number };
  thermalPreview: ThermalPreviewSettings;
  onSelectIds: (ids: string[]) => void;
  onSetActiveTool: (tool: ToolType) => void;
  onSetZoom: (zoom: number) => void;
  onSetPan: (pan: { x: number; y: number }) => void;
  onUpdateLayersLive: (updates: Record<string, Partial<Layer>>) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>, recordHistory?: boolean) => void;
  onCommitHistory: () => void;
  onCreateAt: (tool: ToolType, xIn: number, yIn: number) => void;
  onDropImageFile: (file: File, xIn: number, yIn: number) => void;
  onDuplicate: (ids: string[]) => void;
  onDelete: () => void;
  onMoveZ: (ids: string[], action: 'front' | 'back' | 'forward' | 'backward') => void;
  onAlign: (mode: AlignMode) => void;
}

const HANDLES: Array<{ id: HandleId; style: React.CSSProperties; cursor: string }> = [
  { id: 'nw', style: { top: -4, left: -4 }, cursor: 'nwse-resize' },
  { id: 'n', style: { top: -4, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
  { id: 'ne', style: { top: -4, right: -4 }, cursor: 'nesw-resize' },
  { id: 'e', style: { top: '50%', right: -4, transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
  { id: 'se', style: { bottom: -4, right: -4 }, cursor: 'nwse-resize' },
  { id: 's', style: { bottom: -4, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
  { id: 'sw', style: { bottom: -4, left: -4 }, cursor: 'nesw-resize' },
  { id: 'w', style: { top: '50%', left: -4, transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
];

export const CanvasWorkspace: React.FC<CanvasWorkspaceProps> = ({
  doc,
  layers,
  selectedIds,
  activeTool,
  zoom,
  pan,
  thermalPreview,
  onSelectIds,
  onSetActiveTool,
  onSetZoom,
  onSetPan,
  onUpdateLayersLive,
  onUpdateLayer,
  onCommitHistory,
  onCreateAt,
  onDropImageFile,
  onDuplicate,
  onDelete,
  onMoveZ,
  onAlign,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const artboardRef = useRef<HTMLDivElement>(null);
  const thermalCanvasRef = useRef<HTMLCanvasElement>(null);

  const [viewportSize, setViewportSize] = useState({ w: 800, h: 600 });
  const [cursorIn, setCursorIn] = useState<{ x: number; y: number } | null>(null);
  const [guides, setGuides] = useState<SmartGuide[]>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [rotateHud, setRotateHud] = useState<{ x: number; y: number; deg: number } | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; layerId: string } | null>(null);
  const [isDragOverFile, setIsDragOverFile] = useState(false);

  const dragRef = useRef<DragState | null>(null);

  // Track viewport dimensions for rulers & centering
  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => setViewportSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Close context menu on click outside
  useEffect(() => {
    const close = () => setContextMenu(null);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  // Live 1-bit Thermal Preview overlay rendering
  useEffect(() => {
    if (!thermalPreview.enabled) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const rendered = await renderDocumentToCanvas(doc, layers, {
        dpi: doc.dpi,
        thermalPreview: true,
        ditherMode: thermalPreview.ditherMode,
        threshold: thermalPreview.threshold,
      });
      if (cancelled || !thermalCanvasRef.current) return;
      const target = thermalCanvasRef.current;
      target.width = rendered.width;
      target.height = rendered.height;
      target.getContext('2d')!.drawImage(rendered, 0, 0);
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [doc, layers, thermalPreview]);

  const artW = inToScreenPx(doc.widthIn, zoom);
  const artH = inToScreenPx(doc.heightIn, zoom);
  const originLeft = (viewportSize.w - artW) / 2 + pan.x;
  const originTop = (viewportSize.h - artH) / 2 + pan.y;

  const clientToDocIn = useCallback(
    (clientX: number, clientY: number) => {
      const ab = artboardRef.current;
      if (!ab) return { x: 0, y: 0 };
      const rect = ab.getBoundingClientRect();
      return {
        x: screenPxToIn(clientX - rect.left, zoom),
        y: screenPxToIn(clientY - rect.top, zoom),
      };
    },
    [zoom]
  );

  // Compute magnetic snap targets for moving layers
  const computeSnap = useCallback(
    (
      movingIds: string[],
      rawX: number,
      rawY: number,
      width: number,
      height: number
    ): { x: number; y: number; guides: SmartGuide[] } => {
      const tol = 0.045; // inches
      const activeGuides: SmartGuide[] = [];
      let bestX = rawX;
      let bestY = rawY;
      let minDx = tol;
      let minDy = tol;

      if (doc.showSmartGuides) {
        const snapXs: Array<{ target: number; label?: string }> = [
          { target: 0 },
          { target: doc.widthIn / 2, label: 'Center' },
          { target: doc.widthIn },
        ];
        const snapYs: Array<{ target: number; label?: string }> = [
          { target: 0 },
          { target: doc.heightIn / 2, label: 'Center' },
          { target: doc.heightIn },
        ];

        if (doc.showSafeMargin && doc.safeMarginIn > 0) {
          snapXs.push({ target: doc.safeMarginIn }, { target: doc.widthIn - doc.safeMarginIn });
          snapYs.push({ target: doc.safeMarginIn }, { target: doc.heightIn - doc.safeMarginIn });
        }

        for (const other of layers) {
          if (movingIds.includes(other.id) || !other.visible) continue;
          snapXs.push(
            { target: other.x },
            { target: other.x + other.width / 2 },
            { target: other.x + other.width }
          );
          snapYs.push(
            { target: other.y },
            { target: other.y + other.height / 2 },
            { target: other.y + other.height }
          );
        }

        const movingXs = [
          { val: rawX, offset: 0 },
          { val: rawX + width / 2, offset: -width / 2 },
          { val: rawX + width, offset: -width },
        ];
        const movingYs = [
          { val: rawY, offset: 0 },
          { val: rawY + height / 2, offset: -height / 2 },
          { val: rawY + height, offset: -height },
        ];

        let snappedGuideX: SmartGuide | null = null;
        for (const m of movingXs) {
          for (const t of snapXs) {
            const d = Math.abs(m.val - t.target);
            if (d < minDx) {
              minDx = d;
              bestX = t.target + m.offset;
              snappedGuideX = { axis: 'x', posIn: t.target, label: t.label };
            }
          }
        }

        let snappedGuideY: SmartGuide | null = null;
        for (const m of movingYs) {
          for (const t of snapYs) {
            const d = Math.abs(m.val - t.target);
            if (d < minDy) {
              minDy = d;
              bestY = t.target + m.offset;
              snappedGuideY = { axis: 'y', posIn: t.target, label: t.label };
            }
          }
        }

        if (snappedGuideX) activeGuides.push(snappedGuideX);
        if (snappedGuideY) activeGuides.push(snappedGuideY);
      }

      if (doc.snapToGrid && activeGuides.length === 0 && doc.gridSizeIn > 0) {
        const g = doc.gridSizeIn;
        bestX = Math.round(rawX / g) * g;
        bestY = Math.round(rawY / g) * g;
      }

      return { x: roundTo(bestX), y: roundTo(bestY), guides: activeGuides };
    },
    [doc, layers]
  );

  // Global mouse move / up listeners for active drag
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const vp = viewportRef.current;
      if (vp) {
        const pos = clientToDocIn(e.clientX, e.clientY);
        setCursorIn(pos);
      }

      const drag = dragRef.current;
      if (!drag) return;

      const dxPx = e.clientX - drag.startClientX;
      const dyPx = e.clientY - drag.startClientY;
      if (Math.abs(dxPx) > 2 || Math.abs(dyPx) > 2) {
        drag.didMove = true;
      }

      if (drag.mode === 'pan' && drag.initialPan) {
        onSetPan({ x: drag.initialPan.x + dxPx, y: drag.initialPan.y + dyPx });
        return;
      }

      if (drag.mode === 'marquee' && drag.marqueeStart && vp) {
        const rect = vp.getBoundingClientRect();
        const curX = e.clientX - rect.left;
        const curY = e.clientY - rect.top;
        drag.marqueeCurrent = { x: curX, y: curY };
        const left = Math.min(drag.marqueeStart.x, curX);
        const top = Math.min(drag.marqueeStart.y, curY);
        const width = Math.abs(curX - drag.marqueeStart.x);
        const height = Math.abs(curY - drag.marqueeStart.y);
        setMarqueeBox({ left, top, width, height });
        return;
      }

      if (drag.mode === 'move' && drag.initialLayers) {
        const dxIn = screenPxToIn(dxPx, zoom);
        const dyIn = screenPxToIn(dyPx, zoom);
        const ids = Object.keys(drag.initialLayers);

        if (ids.length === 1) {
          const id = ids[0];
          const init = drag.initialLayers[id];
          const snapped = computeSnap(
            ids,
            init.x + dxIn,
            init.y + dyIn,
            init.width,
            init.height
          );
          setGuides(snapped.guides);
          onUpdateLayersLive({ [id]: { x: snapped.x, y: snapped.y } });
        } else {
          // Group move
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (const init of Object.values(drag.initialLayers)) {
            minX = Math.min(minX, init.x);
            minY = Math.min(minY, init.y);
            maxX = Math.max(maxX, init.x + init.width);
            maxY = Math.max(maxY, init.y + init.height);
          }
          const snapped = computeSnap(
            ids,
            minX + dxIn,
            minY + dyIn,
            maxX - minX,
            maxY - minY
          );
          const adjDx = snapped.x - minX;
          const adjDy = snapped.y - minY;
          setGuides(snapped.guides);
          const updates: Record<string, Partial<Layer>> = {};
          for (const [id, init] of Object.entries(drag.initialLayers)) {
            updates[id] = { x: roundTo(init.x + adjDx), y: roundTo(init.y + adjDy) };
          }
          onUpdateLayersLive(updates);
        }
        return;
      }

      if (drag.mode === 'resize' && drag.initialLayers && drag.activeId && drag.handle) {
        const init = drag.initialLayers[drag.activeId];
        if (!init) return;
        const rad = ((init.rotation || 0) * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const rawDx = screenPxToIn(dxPx, zoom);
        const rawDy = screenPxToIn(dyPx, zoom);
        // Project pointer delta onto layer's local rotated axes
        const ldx = rawDx * cos + rawDy * sin;
        const ldy = -rawDx * sin + rawDy * cos;

        const minSize = 0.08;
        let { x, y, width, height } = init;
        const h = drag.handle;

        let newW = width;
        let newH = height;
        let shiftLocalX = 0;
        let shiftLocalY = 0;

        if (h.includes('e')) {
          newW = Math.max(minSize, width + ldx);
          shiftLocalX = (newW - width) / 2;
        }
        if (h.includes('w')) {
          newW = Math.max(minSize, width - ldx);
          shiftLocalX = -(newW - width) / 2;
        }
        if (h.includes('s')) {
          newH = Math.max(minSize, height + ldy);
          shiftLocalY = (newH - height) / 2;
        }
        if (h.includes('n')) {
          newH = Math.max(minSize, height - ldy);
          shiftLocalY = -(newH - height) / 2;
        }

        // Shift center back in world space so opposite edge stays pinned
        const oldCx = x + width / 2;
        const oldCy = y + height / 2;
        const newCx = oldCx + shiftLocalX * cos - shiftLocalY * sin;
        const newCy = oldCy + shiftLocalX * sin + shiftLocalY * cos;

        onUpdateLayersLive({
          [drag.activeId]: {
            x: roundTo(newCx - newW / 2),
            y: roundTo(newCy - newH / 2),
            width: roundTo(newW),
            height: roundTo(newH),
          },
        });
        return;
      }

      if (
        drag.mode === 'rotate' &&
        drag.activeId &&
        drag.centerClientX !== undefined &&
        drag.centerClientY !== undefined
      ) {
        const angleRad = Math.atan2(
          e.clientY - drag.centerClientY,
          e.clientX - drag.centerClientX
        );
        let deg = (angleRad * 180) / Math.PI + 90;
        if (e.shiftKey) {
          deg = Math.round(deg / 15) * 15;
        }
        const normalized = Math.round(((deg + 180) % 360 + 360) % 360 - 180);
        onUpdateLayersLive({ [drag.activeId]: { rotation: normalized } });
        setRotateHud({ x: e.clientX, y: e.clientY, deg: normalized });
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      setGuides([]);
      setRotateHud(null);

      if (drag.mode === 'marquee' && drag.marqueeStart && drag.marqueeCurrent && artboardRef.current) {
        const leftPx = Math.min(drag.marqueeStart.x, drag.marqueeCurrent.x);
        const topPx = Math.min(drag.marqueeStart.y, drag.marqueeCurrent.y);
        const rightPx = Math.max(drag.marqueeStart.x, drag.marqueeCurrent.x);
        const bottomPx = Math.max(drag.marqueeStart.y, drag.marqueeCurrent.y);
        setMarqueeBox(null);

        if (rightPx - leftPx > 4 || bottomPx - topPx > 4) {
          const vpRect = viewportRef.current!.getBoundingClientRect();
          const abRect = artboardRef.current.getBoundingClientRect();
          const selLeftIn = screenPxToIn(vpRect.left + leftPx - abRect.left, zoom);
          const selTopIn = screenPxToIn(vpRect.top + topPx - abRect.top, zoom);
          const selRightIn = screenPxToIn(vpRect.left + rightPx - abRect.left, zoom);
          const selBottomIn = screenPxToIn(vpRect.top + bottomPx - abRect.top, zoom);

          const hits = layers
            .filter(
              (l) =>
                l.visible &&
                !l.locked &&
                l.x < selRightIn &&
                l.x + l.width > selLeftIn &&
                l.y < selBottomIn &&
                l.y + l.height > selTopIn
            )
            .map((l) => l.id);
          onSelectIds(hits);
        }
        return;
      }

      if ((drag.mode === 'move' || drag.mode === 'resize' || drag.mode === 'rotate') && drag.didMove) {
        onCommitHistory();
      }
      void e;
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [clientToDocIn, computeSnap, layers, onCommitHistory, onSelectIds, onSetPan, onUpdateLayersLive, zoom]);

  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button === 1 || activeTool === 'hand') {
      e.preventDefault();
      dragRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        initialPan: { ...pan },
        didMove: false,
      };
      return;
    }

    if (e.button !== 0) return;
    setEditingTextId(null);

    if (activeTool !== 'select') {
      const pos = clientToDocIn(e.clientX, e.clientY);
      onCreateAt(activeTool, pos.x, pos.y);
      onSetActiveTool('select');
      return;
    }

    if (!e.shiftKey) {
      onSelectIds([]);
    }

    const rect = viewportRef.current!.getBoundingClientRect();
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;
    dragRef.current = {
      mode: 'marquee',
      startClientX: e.clientX,
      startClientY: e.clientY,
      marqueeStart: { x: startX, y: startY },
      marqueeCurrent: { x: startX, y: startY },
      didMove: false,
    };
  };

  const handleLayerMouseDown = (e: React.MouseEvent, layer: Layer) => {
    if (activeTool === 'hand') return;
    if (activeTool !== 'select') return;
    e.stopPropagation();

    if (e.button === 2) {
      if (!selectedIds.includes(layer.id)) onSelectIds([layer.id]);
      setContextMenu({ x: e.clientX, y: e.clientY, layerId: layer.id });
      return;
    }

    if (e.button !== 0) return;
    if (editingTextId === layer.id) return;
    setEditingTextId(null);

    let nextSelected: string[];
    if (e.shiftKey) {
      nextSelected = selectedIds.includes(layer.id)
        ? selectedIds.filter((id) => id !== layer.id)
        : [...selectedIds, layer.id];
    } else if (selectedIds.includes(layer.id)) {
      nextSelected = selectedIds;
    } else {
      nextSelected = [layer.id];
    }
    onSelectIds(nextSelected);

    if (layer.locked) return;

    const initialLayers: NonNullable<DragState['initialLayers']> = {};
    for (const l of layers) {
      if (nextSelected.includes(l.id) && !l.locked) {
        initialLayers[l.id] = {
          x: l.x,
          y: l.y,
          width: l.width,
          height: l.height,
          rotation: l.rotation,
        };
      }
    }

    dragRef.current = {
      mode: 'move',
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialLayers,
      didMove: false,
    };
  };

  const handleResizeMouseDown = (e: React.MouseEvent, layer: Layer, handle: HandleId) => {
    e.stopPropagation();
    if (layer.locked) return;
    dragRef.current = {
      mode: 'resize',
      startClientX: e.clientX,
      startClientY: e.clientY,
      activeId: layer.id,
      handle,
      initialLayers: {
        [layer.id]: {
          x: layer.x,
          y: layer.y,
          width: layer.width,
          height: layer.height,
          rotation: layer.rotation,
        },
      },
      didMove: false,
    };
  };

  const handleRotateMouseDown = (e: React.MouseEvent, layer: Layer) => {
    e.stopPropagation();
    if (layer.locked || !artboardRef.current) return;
    const abRect = artboardRef.current.getBoundingClientRect();
    const cx = abRect.left + inToScreenPx(layer.x + layer.width / 2, zoom);
    const cy = abRect.top + inToScreenPx(layer.y + layer.height / 2, zoom);
    dragRef.current = {
      mode: 'rotate',
      startClientX: e.clientX,
      startClientY: e.clientY,
      activeId: layer.id,
      centerClientX: cx,
      centerClientY: cy,
      didMove: false,
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      onSetZoom(Math.max(0.4, Math.min(4, +(zoom + delta).toFixed(2))));
    } else {
      onSetPan({ x: pan.x - e.deltaX, y: pan.y - e.deltaY });
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      const pos = clientToDocIn(e.clientX, e.clientY);
      onDropImageFile(file, pos.x, pos.y);
    }
  };

  const dotW = Math.round(doc.widthIn * doc.dpi);
  const dotH = Math.round(doc.heightIn * doc.dpi);
  const mmW = (doc.widthIn * MM_PER_INCH).toFixed(1);
  const mmH = (doc.heightIn * MM_PER_INCH).toFixed(1);
  const gridPx = inToScreenPx(doc.gridSizeIn, zoom);

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[#161619]">
      {/* Top ruler corner + horizontal ruler */}
      <div className="flex shrink-0">
        <div className="w-5 h-5 bg-[#1b1b1f] border-r border-b border-[#323238] flex items-center justify-center text-[8px] font-mono text-zinc-500 uppercase">
          {doc.unit}
        </div>
        <div className="flex-1 min-w-0">
          <HorizontalRuler
            doc={doc}
            zoom={zoom}
            originOffsetPx={originLeft}
            cursorPosIn={cursorIn?.x ?? null}
            lengthPx={viewportSize.w}
          />
        </div>
      </div>

      {/* Left vertical ruler + canvas viewport */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <VerticalRuler
          doc={doc}
          zoom={zoom}
          originOffsetPx={originTop}
          cursorPosIn={cursorIn?.y ?? null}
          lengthPx={viewportSize.h}
        />

        <div
          ref={viewportRef}
          onMouseDown={handleViewportMouseDown}
          onMouseLeave={() => setCursorIn(null)}
          onWheel={handleWheel}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOverFile(true);
          }}
          onDragLeave={() => setIsDragOverFile(false)}
          onDrop={handleDrop}
          onContextMenu={(e) => e.preventDefault()}
          className={`relative flex-1 overflow-hidden studio-canvas-bg ${
            activeTool === 'hand'
              ? 'cursor-grab active:cursor-grabbing'
              : activeTool !== 'select'
                ? 'cursor-crosshair'
                : 'cursor-default'
          }`}
        >
          {/* Artboard Paper Sheet */}
          <div
            ref={artboardRef}
            className="absolute shadow-[0_24px_70px_rgba(0,0,0,0.75),0_0_0_1px_rgba(255,255,255,0.08)]"
            style={{
              left: `${originLeft}px`,
              top: `${originTop}px`,
              width: `${artW}px`,
              height: `${artH}px`,
              backgroundColor: doc.backgroundColor || '#ffffff',
            }}
          >
            {/* Optional Grid Overlay */}
            {doc.showGrid && gridPx >= 6 && (
              <div
                className="absolute inset-0 pointer-events-none z-10"
                style={{
                  backgroundImage: `linear-gradient(to right, rgba(59,130,246,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(59,130,246,0.16) 1px, transparent 1px)`,
                  backgroundSize: `${gridPx}px ${gridPx}px`,
                }}
              />
            )}

            {/* Optional Safe Print Margin Guide */}
            {doc.showSafeMargin && doc.safeMarginIn > 0 && (
              <div
                className="absolute pointer-events-none border border-dashed border-emerald-500/45 z-10"
                style={{
                  left: `${inToScreenPx(doc.safeMarginIn, zoom)}px`,
                  top: `${inToScreenPx(doc.safeMarginIn, zoom)}px`,
                  right: `${inToScreenPx(doc.safeMarginIn, zoom)}px`,
                  bottom: `${inToScreenPx(doc.safeMarginIn, zoom)}px`,
                }}
              />
            )}

            {/* Interactive Layers */}
            {layers.map((layer) => {
              if (!layer.visible) return null;
              const isSelected = selectedIds.includes(layer.id);
              const isSingleSelected = isSelected && selectedIds.length === 1;
              const lx = inToScreenPx(layer.x, zoom);
              const ly = inToScreenPx(layer.y, zoom);
              const lw = Math.max(4, inToScreenPx(layer.width, zoom));
              const lh = Math.max(4, inToScreenPx(layer.height, zoom));

              return (
                <div
                  key={layer.id}
                  onMouseDown={(e) => handleLayerMouseDown(e, layer)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (layer.type === 'text' && !layer.locked) {
                      setEditingTextId(layer.id);
                    }
                  }}
                  style={{
                    position: 'absolute',
                    left: `${lx}px`,
                    top: `${ly}px`,
                    width: `${lw}px`,
                    height: `${lh}px`,
                    transform: layer.rotation ? `rotate(${layer.rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                    opacity: thermalPreview.enabled ? 0.01 : layer.opacity,
                    zIndex: isSelected ? 25 : 20,
                  }}
                  className={`${
                    layer.locked ? 'cursor-not-allowed' : activeTool === 'select' ? 'cursor-move' : ''
                  } ${
                    !isSelected && activeTool === 'select' && !layer.locked
                      ? 'hover:outline hover:outline-1 hover:outline-blue-400/60'
                      : ''
                  }`}
                >
                  <LayerRenderer
                    layer={layer}
                    zoom={zoom}
                    isEditingText={editingTextId === layer.id}
                    onChangeText={(txt) => onUpdateLayer(layer.id, { text: txt } as Partial<Layer>, false)}
                    onFinishEditText={() => {
                      setEditingTextId(null);
                      onCommitHistory();
                    }}
                  />

                  {/* Selection Box & Handles */}
                  {isSelected && (
                    <div
                      className={`absolute inset-0 pointer-events-none border ${
                        layer.locked ? 'border-amber-400 border-dashed' : 'border-blue-500'
                      }`}
                    >
                      {isSingleSelected && !layer.locked && (
                        <>
                          {/* Top Rotation Stem + Knob */}
                          <div
                            onMouseDown={(e) => handleRotateMouseDown(e, layer)}
                            title="Drag to rotate (Shift = 15° snap)"
                            className="absolute -top-6 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-auto cursor-grab active:cursor-grabbing"
                          >
                            <div className="w-2.5 h-2.5 rounded-full bg-white border-[1.5px] border-blue-500 shadow" />
                            <div className="w-px h-3.5 bg-blue-500" />
                          </div>

                          {/* 8 Resize Handles */}
                          {HANDLES.map((h) => (
                            <div
                              key={h.id}
                              onMouseDown={(e) => handleResizeMouseDown(e, layer, h.id)}
                              style={{ ...h.style, cursor: h.cursor }}
                              className="absolute w-2 h-2 bg-white border-[1.5px] border-blue-500 rounded-[1px] pointer-events-auto shadow-sm"
                            />
                          ))}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Live 1-Bit Thermal B&W Overlay */}
            {thermalPreview.enabled && (
              <canvas
                ref={thermalCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none z-15"
                style={{ imageRendering: 'pixelated' }}
              />
            )}

            {/* Magnetic Smart Guides */}
            {guides.map((g, i) =>
              g.axis === 'x' ? (
                <div
                  key={`gx_${i}`}
                  className="absolute top-0 bottom-0 w-px bg-fuchsia-500 pointer-events-none z-40"
                  style={{ left: `${inToScreenPx(g.posIn, zoom)}px` }}
                />
              ) : (
                <div
                  key={`gy_${i}`}
                  className="absolute left-0 right-0 h-px bg-fuchsia-500 pointer-events-none z-40"
                  style={{ top: `${inToScreenPx(g.posIn, zoom)}px` }}
                />
              )
            )}

            {/* Thermal Preview Badge */}
            {thermalPreview.enabled && (
              <div className="absolute -top-6 left-0 px-2 py-0.5 rounded bg-amber-500/90 text-black text-[10px] font-bold tracking-wide pointer-events-none">
                1-BIT THERMAL PREVIEW · {thermalPreview.ditherMode.toUpperCase()}
              </div>
            )}

            {/* Page Size Caption above Artboard */}
            {!thermalPreview.enabled && (
              <div className="absolute -top-5 left-0 text-[10px] font-mono text-zinc-400 pointer-events-none flex items-center gap-2">
                <span>
                  {doc.widthIn.toFixed(2)}" × {doc.heightIn.toFixed(2)}"
                </span>
                <span className="text-zinc-600">·</span>
                <span>
                  {mmW} × {mmH} mm
                </span>
              </div>
            )}
          </div>

          {/* Drag-and-drop image overlay */}
          {isDragOverFile && (
            <div className="absolute inset-4 rounded-xl border-2 border-dashed border-blue-400 bg-blue-500/10 flex items-center justify-center pointer-events-none z-50">
              <div className="px-4 py-2 rounded-lg bg-[#1f1f23] border border-blue-500/60 text-sm font-semibold text-blue-300 shadow-xl">
                Drop image to place on 3"×4" page
              </div>
            </div>
          )}

          {/* Marquee Multi-Select Box */}
          {marqueeBox && (
            <div
              className="absolute border border-blue-400 bg-blue-500/15 pointer-events-none z-40"
              style={{
                left: `${marqueeBox.left}px`,
                top: `${marqueeBox.top}px`,
                width: `${marqueeBox.width}px`,
                height: `${marqueeBox.height}px`,
              }}
            />
          )}

          {/* Rotation Angle HUD */}
          {rotateHud && (
            <div
              className="fixed px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[11px] font-mono text-zinc-100 pointer-events-none z-50 shadow-lg"
              style={{ left: rotateHud.x + 14, top: rotateHud.y + 14 }}
            >
              {rotateHud.deg}°
            </div>
          )}

          {/* Right-Click Context Menu */}
          {contextMenu && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              style={{ left: contextMenu.x, top: contextMenu.y }}
              className="fixed w-48 bg-[#232328] border border-[#3a3a42] rounded-lg shadow-2xl p-1 z-50 text-[11.5px]"
            >
              {[
                { label: 'Duplicate', action: () => onDuplicate(selectedIds) },
                { divider: true },
                { label: 'Bring to Front', action: () => onMoveZ(selectedIds, 'front') },
                { label: 'Bring Forward', action: () => onMoveZ(selectedIds, 'forward') },
                { label: 'Send Backward', action: () => onMoveZ(selectedIds, 'backward') },
                { label: 'Send to Back', action: () => onMoveZ(selectedIds, 'back') },
                { divider: true },
                { label: 'Center Horizontally', action: () => onAlign('centerH') },
                { label: 'Center Vertically', action: () => onAlign('centerV') },
                {
                  label: layers.find((l) => l.id === contextMenu.layerId)?.locked
                    ? 'Unlock Layer'
                    : 'Lock Layer',
                  action: () => {
                    const target = layers.find((l) => l.id === contextMenu.layerId);
                    if (target) onUpdateLayer(target.id, { locked: !target.locked });
                  },
                },
                { divider: true },
                { label: 'Delete', action: onDelete, danger: true },
              ].map((item, idx) =>
                'divider' in item ? (
                  <div key={idx} className="my-1 border-t border-[#323238]" />
                ) : (
                  <button
                    key={item.label}
                    onClick={() => {
                      item.action();
                      setContextMenu(null);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded text-left hover:bg-[#32323c] ${
                      item.danger ? 'text-rose-400' : 'text-zinc-200'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Studio Status Bar */}
      <footer className="h-6 bg-[#1f1f23] border-t border-[#323238] px-3 flex items-center justify-between text-[10.5px] font-mono text-zinc-400 shrink-0">
        <div className="flex items-center gap-3">
          <span>
            {doc.widthIn.toFixed(2)}" × {doc.heightIn.toFixed(2)}" ({mmW}×{mmH} mm)
          </span>
          <span className="text-zinc-600">|</span>
          <span>
            {doc.dpi} DPI · {dotW}×{dotH} dots
          </span>
        </div>
        <div className="flex items-center gap-3">
          {cursorIn && (
            <span>
              X:{formatUnit(cursorIn.x, doc.unit, doc.dpi)} Y:{formatUnit(cursorIn.y, doc.unit, doc.dpi)}{' '}
              {doc.unit}
            </span>
          )}
          <span className="text-zinc-600">|</span>
          <span>
            {selectedIds.length === 0
              ? `${layers.length} layers`
              : `${selectedIds.length} selected`}
          </span>
        </div>
      </footer>
    </div>
  );
};
