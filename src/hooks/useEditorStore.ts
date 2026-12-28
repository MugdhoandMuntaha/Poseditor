import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AlignMode,
  DistributeMode,
  DocumentConfig,
  EditorStateSnapshot,
  Layer,
  LayerType,
  PosTemplate,
  ThermalPreviewSettings,
  ToolType,
} from '../types/editor';
import { DEFAULT_DOC, POS_TEMPLATES } from '../data/templates';
import { makeId, roundTo } from '../utils/units';

const STORAGE_KEY = 'pos-editor-v1';
const MAX_HISTORY = 60;

function cloneSnapshot(doc: DocumentConfig, layers: Layer[]): EditorStateSnapshot {
  return {
    doc: JSON.parse(JSON.stringify(doc)),
    layers: JSON.parse(JSON.stringify(layers)),
  };
}

function loadInitialState(): EditorStateSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<EditorStateSnapshot>;
      if (parsed.doc && Array.isArray(parsed.layers)) {
        return {
          doc: { ...DEFAULT_DOC, ...parsed.doc },
          layers: parsed.layers,
        };
      }
    }
  } catch {
    // ignore corrupted localStorage
  }
  const tpl = POS_TEMPLATES[0];
  return cloneSnapshot({ ...DEFAULT_DOC, ...tpl.doc }, tpl.layers);
}

export function createDefaultLayer(type: LayerType, x: number, y: number, src?: string): Layer {
  const id = makeId(type);
  const MONO = '"JetBrains Mono", "Cascadia Mono", "Consolas", monospace';
  const SANS = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  switch (type) {
    case 'text':
      return {
        id,
        name: 'Text Layer',
        type: 'text',
        x: roundTo(x),
        y: roundTo(y),
        width: 1.8,
        height: 0.36,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: 'Double-click to edit',
        fontFamily: SANS,
        fontSizePt: 10,
        fontWeight: 700,
        italic: false,
        underline: false,
        align: 'left',
        lineHeight: 1.25,
        letterSpacingPt: 0,
        color: '#000000',
        backgroundColor: 'transparent',
        paddingPt: 2,
        borderRadiusPt: 0,
      };
    case 'barcode':
      return {
        id,
        name: 'Barcode',
        type: 'barcode',
        x: roundTo(x),
        y: roundTo(y),
        width: 2.1,
        height: 0.62,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        value: 'POS-2026-001',
        format: 'CODE128',
        displayValue: true,
        fontSizePt: 7.5,
        lineColor: '#000000',
        background: '#ffffff',
        marginPx: 3,
      };
    case 'qr':
      return {
        id,
        name: 'QR Code',
        type: 'qr',
        x: roundTo(x),
        y: roundTo(y),
        width: 0.9,
        height: 0.9,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        value: 'https://pos.example.com/order/1048',
        errorCorrectionLevel: 'M',
        darkColor: '#000000',
        lightColor: '#ffffff',
        quietZone: 1,
      };
    case 'image':
      return {
        id,
        name: 'Image / Logo',
        type: 'image',
        x: roundTo(x),
        y: roundTo(y),
        width: 1.2,
        height: 1.2,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        src: src || '',
        fit: 'contain',
        brightness: 0,
        contrast: 15,
        threshold: 140,
        ditherMode: 'floyd-steinberg',
        invert: false,
      };
    case 'shape':
      return {
        id,
        name: 'Rectangle',
        type: 'shape',
        x: roundTo(x),
        y: roundTo(y),
        width: 1.4,
        height: 0.7,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        shape: 'rect',
        fill: 'transparent',
        stroke: '#000000',
        strokeWidthPt: 1.5,
        strokeStyle: 'solid',
        borderRadiusPt: 2,
      };
    case 'line':
      return {
        id,
        name: 'Divider Line',
        type: 'line',
        x: roundTo(x),
        y: roundTo(y),
        width: 2.6,
        height: 0.1,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        stroke: '#000000',
        strokeWidthPt: 1,
        strokeStyle: 'dashed',
        orientation: 'horizontal',
      };
    case 'table':
      return {
        id,
        name: 'Item Table',
        type: 'table',
        x: roundTo(x),
        y: roundTo(y),
        width: 2.72,
        height: 1.35,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        currency: '$',
        fontFamily: MONO,
        fontSizePt: 7,
        showHeader: true,
        showDivider: true,
        showTotals: true,
        taxRate: 8,
        items: [
          { id: makeId('item'), name: 'Sample Item A', qty: 1, price: 9.5 },
          { id: makeId('item'), name: 'Sample Item B', qty: 2, price: 4.25 },
        ],
      };
  }
}

export function useEditorStore() {
  const initialRef = useRef<EditorStateSnapshot | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialState();
  }

  const [doc, setDocState] = useState<DocumentConfig>(initialRef.current.doc);
  const [layers, setLayersState] = useState<Layer[]>(initialRef.current.layers);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [zoom, setZoom] = useState<number>(1.5);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [thermalPreview, setThermalPreview] = useState<ThermalPreviewSettings>({
    enabled: false,
    ditherMode: 'threshold',
    threshold: 165,
  });

  const historyRef = useRef<EditorStateSnapshot[]>([cloneSnapshot(doc, layers)]);
  const historyIdxRef = useRef<number>(0);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });
  const clipboardRef = useRef<Layer[]>([]);

  const stateRef = useRef({ doc, layers });
  stateRef.current = { doc, layers };

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyIdxRef.current > 0,
      canRedo: historyIdxRef.current < historyRef.current.length - 1,
    });
  }, []);

  const pushSnapshot = useCallback(
    (nextDoc: DocumentConfig, nextLayers: Layer[]) => {
      const snap = cloneSnapshot(nextDoc, nextLayers);
      const sliced = historyRef.current.slice(0, historyIdxRef.current + 1);
      sliced.push(snap);
      if (sliced.length > MAX_HISTORY) {
        sliced.shift();
      }
      historyRef.current = sliced;
      historyIdxRef.current = sliced.length - 1;
      syncHistoryMeta();
    },
    [syncHistoryMeta]
  );

  // Auto-save to localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ doc, layers }));
      } catch {
        // ignore quota errors
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [doc, layers]);

  const commitCurrentToHistory = useCallback(() => {
    pushSnapshot(stateRef.current.doc, stateRef.current.layers);
  }, [pushSnapshot]);

  const updateDoc = useCallback(
    (patch: Partial<DocumentConfig>, recordHistory = true) => {
      setDocState((prev) => {
        const next = { ...prev, ...patch };
        if (recordHistory) {
          pushSnapshot(next, stateRef.current.layers);
        }
        return next;
      });
    },
    [pushSnapshot]
  );

  const addLayer = useCallback(
    (layer: Layer, selectAfter = true) => {
      setLayersState((prev) => {
        const next = [...prev, layer];
        pushSnapshot(stateRef.current.doc, next);
        return next;
      });
      if (selectAfter) {
        setSelectedIds([layer.id]);
      }
    },
    [pushSnapshot]
  );

  const updateLayer = useCallback(
    (id: string, patch: Partial<Layer>, recordHistory = true) => {
      setLayersState((prev) => {
        const next = prev.map((l) => (l.id === id ? ({ ...l, ...patch } as Layer) : l));
        if (recordHistory) {
          pushSnapshot(stateRef.current.doc, next);
        }
        return next;
      });
    },
    [pushSnapshot]
  );

  const updateLayersLive = useCallback((updates: Record<string, Partial<Layer>>) => {
    setLayersState((prev) =>
      prev.map((l) => {
        const patch = updates[l.id];
        return patch ? ({ ...l, ...patch } as Layer) : l;
      })
    );
  }, []);

  const deleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    setLayersState((prev) => {
      const next = prev.filter((l) => !selectedIds.includes(l.id) || l.locked);
      if (next.length !== prev.length) {
        pushSnapshot(stateRef.current.doc, next);
      }
      return next;
    });
    setSelectedIds([]);
  }, [selectedIds, pushSnapshot]);

  const deleteLayer = useCallback(
    (id: string) => {
      setLayersState((prev) => {
        const next = prev.filter((l) => l.id !== id);
        pushSnapshot(stateRef.current.doc, next);
        return next;
      });
      setSelectedIds((prev) => prev.filter((sid) => sid !== id));
    },
    [pushSnapshot]
  );

  const duplicateIds = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const newIds: string[] = [];
      setLayersState((prev) => {
        const clones: Layer[] = [];
        for (const l of prev) {
          if (ids.includes(l.id)) {
            const copy = JSON.parse(JSON.stringify(l)) as Layer;
            copy.id = makeId(copy.type);
            copy.name = `${copy.name} Copy`;
            copy.x = roundTo(copy.x + 0.1);
            copy.y = roundTo(copy.y + 0.1);
            copy.locked = false;
            clones.push(copy);
            newIds.push(copy.id);
          }
        }
        const next = [...prev, ...clones];
        pushSnapshot(stateRef.current.doc, next);
        return next;
      });
      setSelectedIds(newIds);
    },
    [pushSnapshot]
  );

  const copySelected = useCallback(() => {
    const selected = stateRef.current.layers.filter((l) => selectedIds.includes(l.id));
    if (selected.length > 0) {
      clipboardRef.current = JSON.parse(JSON.stringify(selected));
    }
  }, [selectedIds]);

  const pasteClipboard = useCallback(() => {
    if (clipboardRef.current.length === 0) return;
    const pasted: Layer[] = clipboardRef.current.map((l) => {
      const copy = JSON.parse(JSON.stringify(l)) as Layer;
      copy.id = makeId(copy.type);
      copy.x = roundTo(copy.x + 0.12);
      copy.y = roundTo(copy.y + 0.12);
      copy.locked = false;
      return copy;
    });
    clipboardRef.current = JSON.parse(JSON.stringify(pasted));
    setLayersState((prev) => {
      const next = [...prev, ...pasted];
      pushSnapshot(stateRef.current.doc, next);
      return next;
    });
    setSelectedIds(pasted.map((l) => l.id));
  }, [pushSnapshot]);

  const reorderLayerByIds = useCallback(
    (dragId: string, targetId: string) => {
      if (dragId === targetId) return;
      setLayersState((prev) => {
        const fromIdx = prev.findIndex((l) => l.id === dragId);
        const toIdx = prev.findIndex((l) => l.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        pushSnapshot(stateRef.current.doc, next);
        return next;
      });
    },
    [pushSnapshot]
  );

  const moveLayerZ = useCallback(
    (ids: string[], action: 'front' | 'back' | 'forward' | 'backward') => {
      if (ids.length === 0) return;
      setLayersState((prev) => {
        const next = [...prev];
        if (action === 'front') {
          const rest = next.filter((l) => !ids.includes(l.id));
          const moved = next.filter((l) => ids.includes(l.id));
          const res = [...rest, ...moved];
          pushSnapshot(stateRef.current.doc, res);
          return res;
        }
        if (action === 'back') {
          const moved = next.filter((l) => ids.includes(l.id));
          const rest = next.filter((l) => !ids.includes(l.id));
          const res = [...moved, ...rest];
          pushSnapshot(stateRef.current.doc, res);
          return res;
        }
        if (action === 'forward') {
          for (let i = next.length - 2; i >= 0; i--) {
            if (ids.includes(next[i].id) && !ids.includes(next[i + 1].id)) {
              const tmp = next[i];
              next[i] = next[i + 1];
              next[i + 1] = tmp;
            }
          }
          pushSnapshot(stateRef.current.doc, next);
          return next;
        }
        // backward
        for (let i = 1; i < next.length; i++) {
          if (ids.includes(next[i].id) && !ids.includes(next[i - 1].id)) {
            const tmp = next[i];
            next[i] = next[i - 1];
            next[i - 1] = tmp;
          }
        }
        pushSnapshot(stateRef.current.doc, next);
        return next;
      });
    },
    [pushSnapshot]
  );

  const alignSelected = useCallback(
    (mode: AlignMode) => {
      if (selectedIds.length === 0) return;
      const currentDoc = stateRef.current.doc;
      setLayersState((prev) => {
        const targets = prev.filter((l) => selectedIds.includes(l.id) && !l.locked);
        if (targets.length === 0) return prev;

        let minX = 0;
        let maxX = currentDoc.widthIn;
        let minY = 0;
        let maxY = currentDoc.heightIn;

        if (targets.length > 1) {
          minX = Math.min(...targets.map((l) => l.x));
          maxX = Math.max(...targets.map((l) => l.x + l.width));
          minY = Math.min(...targets.map((l) => l.y));
          maxY = Math.max(...targets.map((l) => l.y + l.height));
        }

        const next = prev.map((l) => {
          if (!selectedIds.includes(l.id) || l.locked) return l;
          let { x, y } = l;
          if (mode === 'left') x = minX;
          if (mode === 'right') x = maxX - l.width;
          if (mode === 'centerH') x = (minX + maxX) / 2 - l.width / 2;
          if (mode === 'top') y = minY;
          if (mode === 'bottom') y = maxY - l.height;
          if (mode === 'centerV') y = (minY + maxY) / 2 - l.height / 2;
          return { ...l, x: roundTo(x), y: roundTo(y) } as Layer;
        });

        pushSnapshot(currentDoc, next);
        return next;
      });
    },
    [selectedIds, pushSnapshot]
  );

  const distributeSelected = useCallback(
    (mode: DistributeMode) => {
      if (selectedIds.length < 3) return;
      setLayersState((prev) => {
        const targets = prev.filter((l) => selectedIds.includes(l.id) && !l.locked);
        if (targets.length < 3) return prev;

        const updates = new Map<string, { x?: number; y?: number }>();
        if (mode === 'horizontal') {
          const sorted = [...targets].sort((a, b) => a.x - b.x);
          const first = sorted[0];
          const last = sorted[sorted.length - 1];
          const span = last.x + last.width - first.x;
          const totalW = sorted.reduce((sum, l) => sum + l.width, 0);
          const gap = (span - totalW) / (sorted.length - 1);
          let cursor = first.x;
          for (const l of sorted) {
            updates.set(l.id, { x: roundTo(cursor) });
            cursor += l.width + gap;
          }
        } else {
          const sorted = [...targets].sort((a, b) => a.y - b.y);
          const first = sorted[0];
          const last = sorted[sorted.length - 1];
          const span = last.y + last.height - first.y;
          const totalH = sorted.reduce((sum, l) => sum + l.height, 0);
          const gap = (span - totalH) / (sorted.length - 1);
          let cursor = first.y;
          for (const l of sorted) {
            updates.set(l.id, { y: roundTo(cursor) });
            cursor += l.height + gap;
          }
        }

        const next = prev.map((l) => {
          const u = updates.get(l.id);
          return u ? ({ ...l, ...u } as Layer) : l;
        });
        pushSnapshot(stateRef.current.doc, next);
        return next;
      });
    },
    [selectedIds, pushSnapshot]
  );

  const nudgeSelected = useCallback(
    (dxIn: number, dyIn: number) => {
      if (selectedIds.length === 0) return;
      setLayersState((prev) => {
        const next = prev.map((l) => {
          if (!selectedIds.includes(l.id) || l.locked) return l;
          return { ...l, x: roundTo(l.x + dxIn), y: roundTo(l.y + dyIn) } as Layer;
        });
        pushSnapshot(stateRef.current.doc, next);
        return next;
      });
    },
    [selectedIds, pushSnapshot]
  );

  const undo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    const snap = cloneSnapshot(
      historyRef.current[historyIdxRef.current].doc,
      historyRef.current[historyIdxRef.current].layers
    );
    setDocState(snap.doc);
    setLayersState(snap.layers);
    setSelectedIds([]);
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const redo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    const snap = cloneSnapshot(
      historyRef.current[historyIdxRef.current].doc,
      historyRef.current[historyIdxRef.current].layers
    );
    setDocState(snap.doc);
    setLayersState(snap.layers);
    setSelectedIds([]);
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const loadTemplate = useCallback(
    (template: PosTemplate) => {
      const nextDoc = { ...stateRef.current.doc, ...template.doc };
      const nextLayers = JSON.parse(JSON.stringify(template.layers)) as Layer[];
      setDocState(nextDoc);
      setLayersState(nextLayers);
      setSelectedIds([]);
      setPan({ x: 0, y: 0 });
      pushSnapshot(nextDoc, nextLayers);
    },
    [pushSnapshot]
  );

  const loadProjectJson = useCallback(
    (jsonText: string): boolean => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<EditorStateSnapshot>;
        if (!parsed.doc || !Array.isArray(parsed.layers)) return false;
        const nextDoc: DocumentConfig = { ...DEFAULT_DOC, ...parsed.doc };
        const nextLayers = parsed.layers;
        setDocState(nextDoc);
        setLayersState(nextLayers);
        setSelectedIds([]);
        setPan({ x: 0, y: 0 });
        pushSnapshot(nextDoc, nextLayers);
        return true;
      } catch {
        return false;
      }
    },
    [pushSnapshot]
  );

  const exportProjectJson = useCallback(() => {
    return JSON.stringify(
      {
        version: 1,
        app: 'POS Studio',
        doc: stateRef.current.doc,
        layers: stateRef.current.layers,
      },
      null,
      2
    );
  }, []);

  return {
    doc,
    layers,
    selectedIds,
    setSelectedIds,
    activeTool,
    setActiveTool,
    zoom,
    setZoom,
    pan,
    setPan,
    thermalPreview,
    setThermalPreview,
    canUndo: historyMeta.canUndo,
    canRedo: historyMeta.canRedo,
    updateDoc,
    addLayer,
    updateLayer,
    updateLayersLive,
    commitCurrentToHistory,
    deleteSelected,
    deleteLayer,
    duplicateIds,
    copySelected,
    pasteClipboard,
    reorderLayerByIds,
    moveLayerZ,
    alignSelected,
    distributeSelected,
    nudgeSelected,
    undo,
    redo,
    loadTemplate,
    loadProjectJson,
    exportProjectJson,
  };
}
