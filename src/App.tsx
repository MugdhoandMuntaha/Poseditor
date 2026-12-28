import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ImageLayer, LayerType, ToolType } from './types/editor';
import { createDefaultLayer, useEditorStore } from './hooks/useEditorStore';
import { TopBar } from './components/TopBar';
import { ToolRail } from './components/ToolRail';
import { CanvasWorkspace } from './components/CanvasWorkspace';
import { PropertiesPanel } from './components/PropertiesPanel';
import { LayersPanel } from './components/LayersPanel';
import { PrintModal } from './components/PrintModal';
import { PrintOutputFrame } from './components/PrintOutputFrame';
import { renderDocumentToCanvas } from './utils/canvasRenderer';
import { buildEscPosBytes } from './utils/escpos';
import { buildTsplBytes } from './utils/tspl';
import { triggerDownload } from './utils/posTransport';

export default function App() {
  const store = useEditorStore();
  const [printOpen, setPrintOpen] = useState(false);
  const [printJob, setPrintJob] = useState<{ dataUrl: string | null; copies: number }>({
    dataUrl: null,
    copies: 1,
  });
  const [toast, setToast] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const handleFitZoom = useCallback(() => {
    const availH = Math.max(300, window.innerHeight - 140);
    const availW = Math.max(300, window.innerWidth - 380);
    const zH = availH / (store.doc.heightIn * 96);
    const zW = availW / (store.doc.widthIn * 96);
    const fit = Math.max(0.5, Math.min(2.4, Math.min(zH, zW) * 0.88));
    store.setZoom(Number(fit.toFixed(2)));
    store.setPan({ x: 0, y: 0 });
  }, [store]);

  // Fit artboard nicely on initial mount
  useEffect(() => {
    handleFitZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleImageFile = useCallback(
    (file: File, xIn?: number, yIn?: number) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        const dataUrl = reader.result;
        const img = new Image();
        img.onload = () => {
          const maxW = Math.min(1.8, store.doc.widthIn * 0.65);
          const ratio = img.width && img.height ? img.height / img.width : 1;
          const w = Number(maxW.toFixed(2));
          const h = Number(Math.max(0.3, Math.min(store.doc.heightIn * 0.65, w * ratio)).toFixed(2));
          const layer = createDefaultLayer(
            'image',
            xIn !== undefined ? Math.max(0, xIn - w / 2) : (store.doc.widthIn - w) / 2,
            yIn !== undefined ? Math.max(0, yIn - h / 2) : 0.4,
            dataUrl
          ) as ImageLayer;
          layer.width = w;
          layer.height = h;
          layer.name = file.name.replace(/\.[^.]+$/, '').slice(0, 22) || 'Image';
          store.addLayer(layer);
          store.setActiveTool('select');
          showToast(`Added image "${layer.name}"`);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    },
    [showToast, store]
  );

  const handleCreateAt = useCallback(
    (tool: ToolType, xIn: number, yIn: number) => {
      let type: LayerType = 'text';
      if (tool === 'text') type = 'text';
      else if (tool === 'barcode') type = 'barcode';
      else if (tool === 'qr') type = 'qr';
      else if (tool === 'rect') type = 'shape';
      else if (tool === 'line') type = 'line';
      else if (tool === 'table') type = 'table';
      else return;

      const draft = createDefaultLayer(type, 0, 0);
      draft.x = Number(Math.max(0.04, Math.min(store.doc.widthIn - draft.width * 0.5, xIn - draft.width / 2)).toFixed(3));
      draft.y = Number(Math.max(0.04, Math.min(store.doc.heightIn - draft.height * 0.5, yIn - draft.height / 2)).toFixed(3));
      store.addLayer(draft);
    },
    [store]
  );

  const handleQuickAdd = useCallback(
    (type: LayerType) => {
      const draft = createDefaultLayer(type, 0, 0);
      draft.x = Number(((store.doc.widthIn - draft.width) / 2).toFixed(3));
      draft.y = Number(((store.doc.heightIn - draft.height) / 2).toFixed(3));
      store.addLayer(draft);
    },
    [store]
  );

  const handleSaveJson = useCallback(() => {
    const json = store.exportProjectJson();
    const safeName = store.doc.title.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase() || 'pos-page';
    triggerDownload(new Blob([json], { type: 'application/json' }), `${safeName}.pos.json`);
    showToast('Saved project file (.pos.json)');
  }, [showToast, store]);

  const handleExportPng = useCallback(
    async (dpi: 203 | 300, thermal: boolean) => {
      const canvas = await renderDocumentToCanvas(store.doc, store.layers, {
        dpi,
        thermalPreview: thermal,
        ditherMode: store.thermalPreview.ditherMode,
        threshold: store.thermalPreview.threshold,
      });
      const safeName = store.doc.title.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase() || 'pos-page';
      canvas.toBlob((blob) => {
        if (blob) {
          triggerDownload(blob, `${safeName}_${dpi}dpi${thermal ? '_1bit' : ''}.png`);
          showToast(`Exported ${dpi} DPI PNG`);
        }
      }, 'image/png');
    },
    [showToast, store.doc, store.layers, store.thermalPreview]
  );

  const handleExportEscPos = useCallback(async () => {
    const canvas = await renderDocumentToCanvas(store.doc, store.layers, { dpi: 203 });
    const bytes = buildEscPosBytes(canvas, {
      paperWidthDots: 576,
      ditherMode: store.thermalPreview.ditherMode,
      threshold: store.thermalPreview.threshold,
      feedLines: 3,
      cutPaper: 'partial',
      openCashDrawer: false,
    });
    const safeName = store.doc.title.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase() || 'pos-page';
    triggerDownload(
      new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
      `${safeName}.bin`
    );
    showToast(`Exported ESC/POS (${bytes.length.toLocaleString()} bytes)`);
  }, [showToast, store.doc, store.layers, store.thermalPreview]);

  const handleExportTspl = useCallback(async () => {
    const canvas = await renderDocumentToCanvas(store.doc, store.layers, { dpi: store.doc.dpi });
    const bytes = buildTsplBytes(canvas, store.doc, {
      copies: 1,
      ditherMode: store.thermalPreview.ditherMode,
      threshold: store.thermalPreview.threshold,
      gapMm: 2,
    });
    const safeName = store.doc.title.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase() || 'pos-label';
    triggerDownload(
      new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
      `${safeName}.tspl`
    );
    showToast(`Exported TSPL2 (${bytes.length.toLocaleString()} bytes)`);
  }, [showToast, store.doc, store.layers, store.thermalPreview]);

  // Reliable window.print() trigger: wait for image decode before printing
  const handleRequestDriverPrint = useCallback((dataUrl: string, copies: number) => {
    setPrintJob({ dataUrl, copies });
    const img = new Image();
    img.src = dataUrl;
    const fire = () => {
      window.requestAnimationFrame(() => {
        window.setTimeout(() => window.print(), 120);
      });
    };
    if (typeof img.decode === 'function') {
      img.decode().then(fire).catch(fire);
    } else {
      img.onload = fire;
      img.onerror = fire;
    }
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPrintOpen(true);
        return;
      }

      if (ctrl && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveJson();
        return;
      }

      if (isTyping) return;

      if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        store.undo();
        return;
      }
      if ((ctrl && e.key.toLowerCase() === 'y') || (ctrl && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        store.redo();
        return;
      }
      if (ctrl && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        store.copySelected();
        showToast('Copied layer(s)');
        return;
      }
      if (ctrl && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        store.pasteClipboard();
        return;
      }
      if (ctrl && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        store.duplicateIds(store.selectedIds);
        return;
      }
      if (ctrl && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        store.setZoom(Math.min(4, +(store.zoom + 0.15).toFixed(2)));
        return;
      }
      if (ctrl && e.key === '-') {
        e.preventDefault();
        store.setZoom(Math.max(0.4, +(store.zoom - 0.15).toFixed(2)));
        return;
      }
      if (ctrl && e.key === '0') {
        e.preventDefault();
        handleFitZoom();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedIds.length > 0) {
          e.preventDefault();
          store.deleteSelected();
        }
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (store.selectedIds.length > 0) {
          e.preventDefault();
          const step = e.shiftKey ? 0.1 : 0.02;
          if (e.key === 'ArrowLeft') store.nudgeSelected(-step, 0);
          if (e.key === 'ArrowRight') store.nudgeSelected(step, 0);
          if (e.key === 'ArrowUp') store.nudgeSelected(0, -step);
          if (e.key === 'ArrowDown') store.nudgeSelected(0, step);
        }
        return;
      }

      if (e.key === 'Escape') {
        if (printOpen) {
          setPrintOpen(false);
        } else if (store.activeTool !== 'select') {
          store.setActiveTool('select');
        } else {
          store.setSelectedIds([]);
        }
        return;
      }

      // Single-key tool shortcuts
      if (!ctrl && !e.altKey) {
        switch (e.key.toLowerCase()) {
          case 'v':
            store.setActiveTool('select');
            break;
          case 'h':
            store.setActiveTool('hand');
            break;
          case 't':
            store.setActiveTool('text');
            break;
          case 'b':
            store.setActiveTool('barcode');
            break;
          case 'q':
            store.setActiveTool('qr');
            break;
          case 'i':
            imageInputRef.current?.click();
            break;
          case 'r':
            store.setActiveTool('rect');
            break;
          case 'l':
            store.setActiveTool('line');
            break;
          case 'g':
            store.setActiveTool('table');
            break;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleFitZoom, handleSaveJson, printOpen, showToast, store]);

  return (
    <>
      <div id="app-shell" className="h-screen w-screen flex flex-col overflow-hidden bg-[#18181b] text-zinc-100">
        <TopBar
          doc={store.doc}
          canUndo={store.canUndo}
          canRedo={store.canRedo}
          zoom={store.zoom}
          thermalPreview={store.thermalPreview}
          onUpdateDoc={store.updateDoc}
          onUndo={store.undo}
          onRedo={store.redo}
          onZoomChange={store.setZoom}
          onFitZoom={handleFitZoom}
          onThermalChange={store.setThermalPreview}
          onLoadTemplate={(tpl) => {
            store.loadTemplate(tpl);
            showToast(`Loaded template: ${tpl.name}`);
          }}
          onSaveJson={handleSaveJson}
          onOpenJson={() => jsonInputRef.current?.click()}
          onExportPng={handleExportPng}
          onExportEscPos={handleExportEscPos}
          onExportTspl={handleExportTspl}
          onOpenPrint={() => setPrintOpen(true)}
        />

        <div className="flex-1 flex min-h-0 overflow-hidden">
          <ToolRail
            activeTool={store.activeTool}
            onSelectTool={store.setActiveTool}
            onTriggerImageUpload={() => imageInputRef.current?.click()}
          />

          <CanvasWorkspace
            doc={store.doc}
            layers={store.layers}
            selectedIds={store.selectedIds}
            activeTool={store.activeTool}
            zoom={store.zoom}
            pan={store.pan}
            thermalPreview={store.thermalPreview}
            onSelectIds={store.setSelectedIds}
            onSetActiveTool={store.setActiveTool}
            onSetZoom={store.setZoom}
            onSetPan={store.setPan}
            onUpdateLayersLive={store.updateLayersLive}
            onUpdateLayer={store.updateLayer}
            onCommitHistory={store.commitCurrentToHistory}
            onCreateAt={handleCreateAt}
            onDropImageFile={handleImageFile}
            onDuplicate={store.duplicateIds}
            onDelete={store.deleteSelected}
            onMoveZ={store.moveLayerZ}
            onAlign={store.alignSelected}
          />

          {/* Right Dock: Properties + Layers */}
          <aside className="w-[276px] lg:w-[292px] bg-[#1f1f23] border-l border-[#323238] flex flex-col min-h-0 shrink-0 z-20">
            <PropertiesPanel
              doc={store.doc}
              layers={store.layers}
              selectedIds={store.selectedIds}
              onUpdateDoc={store.updateDoc}
              onUpdateLayer={store.updateLayer}
              onAlign={store.alignSelected}
              onDistribute={store.distributeSelected}
            />
            <LayersPanel
              layers={store.layers}
              selectedIds={store.selectedIds}
              onSelectIds={store.setSelectedIds}
              onUpdateLayer={store.updateLayer}
              onReorderByIds={store.reorderLayerByIds}
              onMoveZ={store.moveLayerZ}
              onDuplicate={store.duplicateIds}
              onDelete={store.deleteSelected}
              onQuickAdd={handleQuickAdd}
            />
          </aside>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImageFile(f);
            e.target.value = '';
          }}
        />
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,.pos.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                const ok = store.loadProjectJson(reader.result);
                showToast(ok ? `Opened ${f.name}` : 'Invalid .pos.json file');
              }
            };
            reader.readAsText(f);
            e.target.value = '';
          }}
        />

        {/* Subtle toast notification */}
        {toast && (
          <div className="fixed bottom-9 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-zinc-900/95 border border-zinc-700 text-[11.5px] font-medium text-zinc-100 shadow-2xl pointer-events-none z-50">
            {toast}
          </div>
        )}

        <PrintModal
          open={printOpen}
          doc={store.doc}
          layers={store.layers}
          onClose={() => setPrintOpen(false)}
          onRequestDriverPrint={handleRequestDriverPrint}
        />
      </div>

      {/* Isolated Print Output DOM */}
      <PrintOutputFrame
        doc={store.doc}
        imageDataUrl={printJob.dataUrl}
        copies={printJob.copies}
      />
    </>
  );
}
