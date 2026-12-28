import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Cable,
  CheckCircle2,
  Download,
  FileCode2,
  Image as ImageIcon,
  Loader2,
  Printer,
  Tag,
  Usb,
  X,
} from 'lucide-react';
import type { DitherMode, DocumentConfig, Layer } from '../types/editor';
import { renderDocumentToCanvas } from '../utils/canvasRenderer';
import { buildEscPosBytes } from '../utils/escpos';
import { buildTsplBytes } from '../utils/tspl';
import {
  isWebSerialSupported,
  isWebUsbSupported,
  printViaWebSerial,
  printViaWebUsb,
  triggerDownload,
} from '../utils/posTransport';
import { MM_PER_INCH } from '../utils/units';

interface PrintModalProps {
  open: boolean;
  doc: DocumentConfig;
  layers: Layer[];
  onClose: () => void;
  onRequestDriverPrint: (dataUrl: string, copies: number) => void;
}

type TabId = 'driver' | 'escpos' | 'label';

export const PrintModal: React.FC<PrintModalProps> = ({
  open,
  doc,
  layers,
  onClose,
  onRequestDriverPrint,
}) => {
  const [tab, setTab] = useState<TabId>('driver');
  const [copies, setCopies] = useState(1);
  const [printMode, setPrintMode] = useState<'thermal' | 'hd'>('thermal');
  const [ditherMode, setDitherMode] = useState<DitherMode>('threshold');
  const [threshold, setThreshold] = useState(165);

  // Direct ESC/POS settings
  const [paperWidthDots, setPaperWidthDots] = useState<576 | 608 | 384>(576);
  const [baudRate, setBaudRate] = useState(9600);
  const [feedLines, setFeedLines] = useState(3);
  const [cutPaper, setCutPaper] = useState<'none' | 'partial' | 'full'>('partial');
  const [openCashDrawer, setOpenCashDrawer] = useState(false);

  // TSPL2 label settings
  const [gapMm, setGapMm] = useState(2);

  // Preview + status
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);

  const webSerialOk = isWebSerialSupported();
  const webUsbOk = isWebUsbSupported();

  // Render live preview canvas whenever options change
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRendering(true);
    setStatus(null);

    const timer = window.setTimeout(async () => {
      try {
        const dpi = tab === 'driver' && printMode === 'hd' ? 300 : doc.dpi;
        const useThermal = tab !== 'driver' || printMode === 'thermal';
        const rendered = await renderDocumentToCanvas(doc, layers, {
          dpi,
          thermalPreview: useThermal,
          ditherMode,
          threshold,
        });
        if (cancelled || !previewCanvasRef.current) return;
        const target = previewCanvasRef.current;
        target.width = rendered.width;
        target.height = rendered.height;
        target.getContext('2d')!.drawImage(rendered, 0, 0);
      } finally {
        if (!cancelled) setRendering(false);
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, doc, layers, tab, printMode, ditherMode, threshold]);

  if (!open) return null;

  const getFreshCanvas = async (dpi: number, thermal: boolean) => {
    return renderDocumentToCanvas(doc, layers, {
      dpi,
      thermalPreview: thermal,
      ditherMode,
      threshold,
    });
  };

  const handleDriverPrint = async () => {
    setBusyAction(true);
    setStatus(null);
    try {
      const dpi = printMode === 'hd' ? 300 : doc.dpi;
      const canvas = await getFreshCanvas(dpi, printMode === 'thermal');
      const dataUrl = canvas.toDataURL('image/png');
      onRequestDriverPrint(dataUrl, copies);
      setStatus({ kind: 'ok', msg: 'Print dialog launched for exact physical dimensions.' });
    } catch (err) {
      setStatus({
        kind: 'err',
        msg: err instanceof Error ? err.message : 'Failed to prepare print page.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleEscPosSerial = async () => {
    setBusyAction(true);
    setStatus(null);
    try {
      const canvas = await getFreshCanvas(203, false);
      const bytes = buildEscPosBytes(canvas, {
        paperWidthDots,
        ditherMode,
        threshold,
        feedLines,
        cutPaper,
        openCashDrawer,
      });
      const msg = await printViaWebSerial(bytes, baudRate);
      setStatus({ kind: 'ok', msg });
    } catch (err) {
      setStatus({
        kind: 'err',
        msg: err instanceof Error ? err.message : 'Web Serial print failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleEscPosUsb = async () => {
    setBusyAction(true);
    setStatus(null);
    try {
      const canvas = await getFreshCanvas(203, false);
      const bytes = buildEscPosBytes(canvas, {
        paperWidthDots,
        ditherMode,
        threshold,
        feedLines,
        cutPaper,
        openCashDrawer,
      });
      const msg = await printViaWebUsb(bytes);
      setStatus({ kind: 'ok', msg });
    } catch (err) {
      setStatus({
        kind: 'err',
        msg: err instanceof Error ? err.message : 'WebUSB print failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDownloadEscPos = async () => {
    setBusyAction(true);
    try {
      const canvas = await getFreshCanvas(203, false);
      const bytes = buildEscPosBytes(canvas, {
        paperWidthDots,
        ditherMode,
        threshold,
        feedLines,
        cutPaper,
        openCashDrawer,
      });
      const safeName = doc.title.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase() || 'pos-page';
      triggerDownload(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }), `${safeName}.bin`);
      setStatus({ kind: 'ok', msg: `Exported ${bytes.length.toLocaleString()} bytes raw ESC/POS file.` });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDownloadTspl = async () => {
    setBusyAction(true);
    try {
      const canvas = await getFreshCanvas(doc.dpi, false);
      const bytes = buildTsplBytes(canvas, doc, {
        copies,
        ditherMode,
        threshold,
        gapMm,
      });
      const safeName = doc.title.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase() || 'pos-label';
      triggerDownload(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }), `${safeName}.tspl`);
      setStatus({ kind: 'ok', msg: `Exported TSPL2 label file (${bytes.length.toLocaleString()} bytes).` });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDownloadPng = async (dpi: 203 | 300, thermal: boolean) => {
    setBusyAction(true);
    try {
      const canvas = await getFreshCanvas(dpi, thermal);
      const safeName = doc.title.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase() || 'pos-page';
      canvas.toBlob((blob) => {
        if (blob) {
          triggerDownload(blob, `${safeName}_${dpi}dpi${thermal ? '_1bit' : ''}.png`);
          setStatus({ kind: 'ok', msg: `Downloaded ${dpi} DPI PNG (${canvas.width}×${canvas.height}px).` });
        }
      }, 'image/png');
    } finally {
      setBusyAction(false);
    }
  };

  const mmW = (doc.widthIn * MM_PER_INCH).toFixed(1);
  const mmH = (doc.heightIn * MM_PER_INCH).toFixed(1);

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
      onMouseDown={onClose}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-[#1f1f23] border border-[#383842] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="h-12 px-4 bg-[#25252a] border-b border-[#34343c] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Printer className="w-4 h-4 text-blue-400" />
            <span className="text-sm font-semibold text-zinc-100">Print to POS Machine</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#18181b] border border-[#34343c] text-zinc-300">
              {doc.widthIn.toFixed(2)}" × {doc.heightIn.toFixed(2)}" ({mmW}×{mmH} mm)
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#34343c] text-zinc-400 hover:text-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col md:flex-row min-h-0 flex-1 overflow-hidden">
          {/* Left: Live High-DPI Print Preview */}
          <div className="md:w-[44%] bg-[#141417] border-b md:border-b-0 md:border-r border-[#323238] p-5 flex flex-col items-center justify-center relative min-h-[260px]">
            <div className="relative bg-white shadow-[0_18px_45px_rgba(0,0,0,0.8)] rounded-[2px] overflow-hidden max-w-full max-h-[420px]">
              <canvas
                ref={previewCanvasRef}
                className="max-h-[400px] w-auto h-auto block"
                style={{ imageRendering: printMode === 'thermal' || tab !== 'driver' ? 'pixelated' : 'auto' }}
              />
              {rendering && (
                <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                </div>
              )}
            </div>
            <div className="mt-3 text-[10.5px] font-mono text-zinc-400 text-center">
              {tab === 'driver' && printMode === 'hd'
                ? `300 DPI Preview · ${Math.round(doc.widthIn * 300)}×${Math.round(doc.heightIn * 300)} px`
                : `1-Bit Thermal Preview · ${doc.dpi} DPI · ${ditherMode}`}
            </div>
          </div>

          {/* Right: Tabs + Settings */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Tab Bar */}
            <div className="flex border-b border-[#323238] bg-[#222227] px-2 pt-2 gap-1 shrink-0">
              {[
                { id: 'driver' as TabId, label: 'POS Driver Print', icon: Printer },
                { id: 'escpos' as TabId, label: 'Direct ESC/POS', icon: Usb },
                { id: 'label' as TabId, label: 'TSPL2 / PNG Export', icon: Tag },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setTab(t.id);
                      setStatus(null);
                    }}
                    className={`px-3 py-2 rounded-t-md text-[11.5px] font-medium flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                      active
                        ? 'bg-[#1f1f23] border-blue-500 text-blue-300'
                        : 'border-transparent text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[12px]">
              {/* Shared Thermal Dither Controls */}
              {(tab !== 'driver' || printMode === 'thermal') && (
                <div className="p-3 rounded-lg bg-[#26262c] border border-[#34343c] space-y-2.5">
                  <div className="text-[11px] font-semibold text-zinc-200">
                    Thermal Head Rendering
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-[10.5px] text-zinc-400">Dither Algorithm</span>
                      <select
                        value={ditherMode}
                        onChange={(e) => setDitherMode(e.target.value as DitherMode)}
                        className="w-full bg-[#18181b] border border-[#3a3a42] rounded px-2 py-1.5 text-[11px] text-zinc-100 outline-none"
                      >
                        <option value="threshold">Crisp Threshold (Text/Barcodes)</option>
                        <option value="floyd-steinberg">Floyd-Steinberg (Photos)</option>
                        <option value="atkinson">Atkinson (Logos)</option>
                        <option value="ordered">Ordered Bayer 4×4</option>
                      </select>
                    </label>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10.5px] text-zinc-400">
                        <span>Darkness Threshold</span>
                        <span className="font-mono text-zinc-200">{threshold}</span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={220}
                        value={threshold}
                        onChange={(e) => setThreshold(Number(e.target.value))}
                        className="w-full mt-2"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 1: DRIVER PRINT */}
              {tab === 'driver' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Copies</span>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={copies}
                        onChange={(e) => setCopies(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                        className="w-full bg-[#18181b] border border-[#3a3a42] rounded px-2.5 py-1.5 text-[12px] font-mono text-zinc-100 outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Print Quality Mode</span>
                      <select
                        value={printMode}
                        onChange={(e) => setPrintMode(e.target.value as 'thermal' | 'hd')}
                        className="w-full bg-[#18181b] border border-[#3a3a42] rounded px-2 py-1.5 text-[12px] text-zinc-100 outline-none"
                      >
                        <option value="thermal">Thermal 1-Bit B&amp;W (Sharpest)</option>
                        <option value="hd">300 DPI Grayscale / Color</option>
                      </select>
                    </label>
                  </div>

                  <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-[11px] text-blue-200 space-y-1">
                    <div className="font-semibold text-blue-100">Windows / LAN / Bluetooth POS Checklist:</div>
                    <ul className="list-disc list-inside space-y-0.5 text-blue-200/90">
                      <li>Select your installed POS / Thermal Label printer in the print dialog.</li>
                      <li>Set Paper Size to <strong>{doc.widthIn}" × {doc.heightIn}"</strong> (or {mmW}×{mmH} mm).</li>
                      <li>Set <strong>Margins: None</strong> and <strong>Scale: 100% (Default)</strong>.</li>
                      <li>Disable <strong>Headers and footers</strong> so receipts stay edge-to-edge.</li>
                    </ul>
                  </div>

                  <button
                    onClick={handleDriverPrint}
                    disabled={busyAction}
                    className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print {copies > 1 ? `${copies} Copies` : 'Now'} via POS Driver</span>
                  </button>
                </div>
              )}

              {/* TAB 2: DIRECT ESC/POS */}
              {tab === 'escpos' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Printhead Width</span>
                      <select
                        value={paperWidthDots}
                        onChange={(e) => setPaperWidthDots(Number(e.target.value) as 576 | 608 | 384)}
                        className="w-full bg-[#18181b] border border-[#3a3a42] rounded px-2 py-1.5 text-[11.5px] text-zinc-100 outline-none"
                      >
                        <option value={576}>576 dots (80mm / 3" standard)</option>
                        <option value={608}>608 dots (3" full 203 DPI)</option>
                        <option value={384}>384 dots (58mm / 2" mini)</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Serial Baud Rate</span>
                      <select
                        value={baudRate}
                        onChange={(e) => setBaudRate(Number(e.target.value))}
                        className="w-full bg-[#18181b] border border-[#3a3a42] rounded px-2 py-1.5 text-[11.5px] text-zinc-100 outline-none"
                      >
                        <option value={9600}>9600</option>
                        <option value={19200}>19200</option>
                        <option value={38400}>38400</option>
                        <option value={115200}>115200</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Feed Lines After Print</span>
                      <input
                        type="number"
                        min={0}
                        max={12}
                        value={feedLines}
                        onChange={(e) => setFeedLines(Math.max(0, Math.min(12, Number(e.target.value) || 0)))}
                        className="w-full bg-[#18181b] border border-[#3a3a42] rounded px-2.5 py-1.5 text-[12px] font-mono text-zinc-100 outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Auto-Cut Paper</span>
                      <select
                        value={cutPaper}
                        onChange={(e) => setCutPaper(e.target.value as 'none' | 'partial' | 'full')}
                        className="w-full bg-[#18181b] border border-[#3a3a42] rounded px-2 py-1.5 text-[11.5px] text-zinc-100 outline-none"
                      >
                        <option value="partial">Partial Cut</option>
                        <option value="full">Full Cut</option>
                        <option value="none">No Cut</option>
                      </select>
                    </label>
                  </div>

                  <label className="flex items-center justify-between px-3 py-2 rounded bg-[#26262c] border border-[#34343c] text-zinc-200 text-[11.5px]">
                    <span>Kick Open Cash Drawer (RJ11 pulse)</span>
                    <input
                      type="checkbox"
                      checked={openCashDrawer}
                      onChange={(e) => setOpenCashDrawer(e.target.checked)}
                      className="accent-blue-500"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={handleEscPosUsb}
                      disabled={!webUsbOk || busyAction}
                      className="h-10 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[12px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Usb className="w-4 h-4" />
                      Print via WebUSB
                    </button>
                    <button
                      onClick={handleEscPosSerial}
                      disabled={!webSerialOk || busyAction}
                      className="h-10 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[12px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Cable className="w-4 h-4" />
                      Print via WebSerial
                    </button>
                  </div>

                  {(!webUsbOk || !webSerialOk) && (
                    <div className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
                      Direct browser printing requires Chrome or Edge over HTTPS / localhost. Use the POS Driver Print tab or download the raw ESC/POS binary below.
                    </div>
                  )}

                  <button
                    onClick={handleDownloadEscPos}
                    disabled={busyAction}
                    className="w-full h-9 rounded-lg bg-[#2a2a32] hover:bg-[#35353e] border border-[#3e3e48] text-zinc-200 text-[11.5px] font-medium flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <FileCode2 className="w-4 h-4 text-purple-400" />
                    Download Raw ESC/POS (.bin)
                  </button>
                </div>
              )}

              {/* TAB 3: TSPL2 & PNG EXPORT */}
              {tab === 'label' && (
                <div className="space-y-3.5">
                  <div className="p-3 rounded-lg bg-[#26262c] border border-[#34343c] space-y-2.5">
                    <div className="text-[11.5px] font-semibold text-zinc-200">
                      TSPL2 Thermal Label Printer (Xprinter, TSC, Munbyn, Rollo)
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1">
                        <span className="text-[10.5px] text-zinc-400">Copies</span>
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={copies}
                          onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full bg-[#18181b] border border-[#3a3a42] rounded px-2 py-1 text-[11.5px] font-mono text-zinc-100 outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10.5px] text-zinc-400">Label Gap (mm)</span>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={0.5}
                          value={gapMm}
                          onChange={(e) => setGapMm(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full bg-[#18181b] border border-[#3a3a42] rounded px-2 py-1 text-[11.5px] font-mono text-zinc-100 outline-none"
                        />
                      </label>
                    </div>
                    <button
                      onClick={handleDownloadTspl}
                      disabled={busyAction}
                      className="w-full h-9 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-[12px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      Download TSPL2 File (.tspl)
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      High-Resolution PNG Export
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        onClick={() => handleDownloadPng(203, false)}
                        className="py-2 px-3 rounded-lg bg-[#26262c] hover:bg-[#32323a] border border-[#3a3a42] text-zinc-200 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
                        203 DPI PNG
                      </button>
                      <button
                        onClick={() => handleDownloadPng(300, false)}
                        className="py-2 px-3 rounded-lg bg-[#26262c] hover:bg-[#32323a] border border-[#3a3a42] text-zinc-200 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                        300 DPI PNG
                      </button>
                      <button
                        onClick={() => handleDownloadPng(203, true)}
                        className="py-2 px-3 rounded-lg bg-[#26262c] hover:bg-[#32323a] border border-[#3a3a42] text-zinc-200 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                        1-Bit B&amp;W PNG
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Status Feedback Banner */}
              {status && (
                <div
                  className={`flex items-start gap-2 p-2.5 rounded-lg border text-[11.5px] ${
                    status.kind === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {status.kind === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  )}
                  <span>{status.msg}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
