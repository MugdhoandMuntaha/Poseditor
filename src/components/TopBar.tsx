import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileCode2,
  FolderOpen,
  Grid3x3,
  Image as ImageIcon,
  LayoutTemplate,
  Maximize2,
  Printer,
  Redo2,
  RotateCw,
  Save,
  ScanEye,
  Shield,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DitherMode, DocumentConfig, PosTemplate, ThermalPreviewSettings } from '../types/editor';
import { POS_TEMPLATES } from '../data/templates';
import {
  clampPaperSizeIn,
  findMatchingPreset,
  PAPER_PRESETS,
} from '../data/paperPresets';
import { MM_PER_INCH } from '../utils/units';

interface TopBarProps {
  doc: DocumentConfig;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  thermalPreview: ThermalPreviewSettings;
  onUpdateDoc: (patch: Partial<DocumentConfig>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomChange: (zoom: number) => void;
  onFitZoom: () => void;
  onThermalChange: (next: ThermalPreviewSettings) => void;
  onLoadTemplate: (template: PosTemplate) => void;
  onSaveJson: () => void;
  onOpenJson: () => void;
  onExportPng: (dpi: 203 | 300, thermal: boolean) => void;
  onExportEscPos: () => void;
  onExportTspl: () => void;
  onOpenPrint: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  doc,
  canUndo,
  canRedo,
  zoom,
  thermalPreview,
  onUpdateDoc,
  onUndo,
  onRedo,
  onZoomChange,
  onFitZoom,
  onThermalChange,
  onLoadTemplate,
  onSaveJson,
  onOpenJson,
  onExportPng,
  onExportEscPos,
  onExportTspl,
  onOpenPrint,
}) => {
  const [openMenu, setOpenMenu] = useState<'templates' | 'size' | 'thermal' | 'export' | null>(null);
  const [sizeUnit, setSizeUnit] = useState<'in' | 'mm'>(doc.unit === 'mm' ? 'mm' : 'in');
  const [customW, setCustomW] = useState<string>(doc.widthIn.toFixed(2));
  const [customH, setCustomH] = useState<string>(doc.heightIn.toFixed(2));
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    if (openMenu === 'size') {
      setSizeUnit(doc.unit === 'mm' ? 'mm' : 'in');
    }
  }, [openMenu, doc.unit]);

  useEffect(() => {
    if (sizeUnit === 'mm') {
      setCustomW((doc.widthIn * MM_PER_INCH).toFixed(1));
      setCustomH((doc.heightIn * MM_PER_INCH).toFixed(1));
    } else {
      setCustomW(Number(doc.widthIn.toFixed(3)).toString());
      setCustomH(Number(doc.heightIn.toFixed(3)).toString());
    }
  }, [doc.widthIn, doc.heightIn, sizeUnit, openMenu]);

  const toggleOrientation = () => {
    onUpdateDoc({ widthIn: doc.heightIn, heightIn: doc.widthIn });
  };

  const matchedPreset = findMatchingPreset(doc.widthIn, doc.heightIn);

  const parsedCustomW = Number(customW);
  const parsedCustomH = Number(customH);
  const customValid =
    Number.isFinite(parsedCustomW) &&
    Number.isFinite(parsedCustomH) &&
    parsedCustomW > 0 &&
    parsedCustomH > 0;
  const previewWIn = customValid
    ? sizeUnit === 'mm'
      ? parsedCustomW / MM_PER_INCH
      : parsedCustomW
    : doc.widthIn;
  const previewHIn = customValid
    ? sizeUnit === 'mm'
      ? parsedCustomH / MM_PER_INCH
      : parsedCustomH
    : doc.heightIn;

  const applyCustomSize = () => {
    const rawW = Number(customW);
    const rawH = Number(customH);
    const wIn = sizeUnit === 'mm' ? rawW / MM_PER_INCH : rawW;
    const hIn = sizeUnit === 'mm' ? rawH / MM_PER_INCH : rawH;
    const clamped = clampPaperSizeIn(wIn, hIn);
    onUpdateDoc(clamped);
    setOpenMenu(null);
  };

  return (
    <header
      ref={barRef}
      className="h-12 bg-[#1f1f23] border-b border-[#323238] flex items-center justify-between px-2.5 gap-2 shrink-0 z-30"
    >
      {/* Left: Brand + Document Title + Size Popover + Templates */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-1.5 pr-2 border-r border-[#323238] shrink-0">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm">
            <Printer className="w-4 h-4 text-white" />
          </div>
          <div className="hidden xl:flex flex-col leading-none">
            <span className="text-[12px] font-bold tracking-tight text-zinc-100">POS Studio</span>
            <span className="text-[10px] text-zinc-400">Thermal Editor</span>
          </div>
        </div>

        <input
          type="text"
          value={doc.title}
          onChange={(e) => onUpdateDoc({ title: e.target.value })}
          className="bg-transparent hover:bg-[#2c2c32] focus:bg-[#2c2c32] text-zinc-100 text-[12px] font-medium px-2 py-1 rounded border border-transparent focus:border-blue-500/60 outline-none w-36 xl:w-44 truncate"
          title="Document title"
        />

        {/* Page Size Popover */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'size' ? null : 'size')}
            className="h-7 px-2 rounded bg-[#27272c] hover:bg-[#323238] border border-[#3a3a42] text-[11px] font-mono text-zinc-200 flex items-center gap-1 shrink-0"
            title="Page size & DPI"
          >
            <span>
              {doc.unit === 'mm'
                ? `${(doc.widthIn * MM_PER_INCH).toFixed(0)}×${(doc.heightIn * MM_PER_INCH).toFixed(0)}mm`
                : `${doc.widthIn.toFixed(2)}"×${doc.heightIn.toFixed(2)}"`}
            </span>
            <span className="text-zinc-500">·</span>
            <span className="text-blue-400">{doc.dpi}</span>
            <ChevronDown className="w-3 h-3 text-zinc-400" />
          </button>

          {openMenu === 'size' && (
            <div className="absolute left-0 top-9 w-72 bg-[#232328] border border-[#3a3a42] rounded-lg shadow-2xl p-3 z-50 space-y-2.5">
              <div className="text-[11px] font-semibold text-zinc-300 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span>Page Setup</span>
                  {!matchedPreset && (
                    <span className="px-1.5 py-0.5 rounded bg-blue-600/20 border border-blue-500/40 text-[9.5px] font-mono text-blue-300">
                      Custom
                    </span>
                  )}
                </div>
                <button
                  onClick={toggleOrientation}
                  className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-1"
                >
                  <RotateCw className="w-3 h-3" /> Swap W/H
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PAPER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => {
                      onUpdateDoc({ widthIn: preset.widthIn, heightIn: preset.heightIn });
                      setOpenMenu(null);
                    }}
                    className={`px-2 py-1.5 rounded text-[11px] border text-left transition ${
                      matchedPreset?.id === preset.id
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                        : 'bg-[#2c2c32] border-[#3a3a42] text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                ))}
              </div>

              {/* Custom Paper Size Section */}
              <div className="pt-2 border-t border-[#323238] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                    Custom Paper Size
                  </span>
                  <div className="flex rounded bg-[#18181b] border border-[#3a3a42] p-0.5">
                    {(['in', 'mm'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setSizeUnit(u)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition ${
                          sizeUnit === u
                            ? 'bg-blue-600 text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-zinc-400">Width ({sizeUnit})</span>
                    <input
                      type="number"
                      step={sizeUnit === 'mm' ? 1 : 0.1}
                      min={sizeUnit === 'mm' ? 12.7 : 0.5}
                      max={sizeUnit === 'mm' ? 304.8 : 12}
                      value={customW}
                      onChange={(e) => setCustomW(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') applyCustomSize();
                      }}
                      className="w-full bg-[#18181b] border border-[#3a3a42] focus:border-blue-500 rounded px-2 py-1 text-[11px] font-mono text-zinc-100 outline-none"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-zinc-400">Height ({sizeUnit})</span>
                    <input
                      type="number"
                      step={sizeUnit === 'mm' ? 1 : 0.1}
                      min={sizeUnit === 'mm' ? 12.7 : 0.5}
                      max={sizeUnit === 'mm' ? 609.6 : 24}
                      value={customH}
                      onChange={(e) => setCustomH(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') applyCustomSize();
                      }}
                      className="w-full bg-[#18181b] border border-[#3a3a42] focus:border-blue-500 rounded px-2 py-1 text-[11px] font-mono text-zinc-100 outline-none"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono text-zinc-500">
                    {sizeUnit === 'mm'
                      ? `${previewWIn.toFixed(2)}" × ${previewHIn.toFixed(2)}"`
                      : `${(previewWIn * MM_PER_INCH).toFixed(1)} × ${(previewHIn * MM_PER_INCH).toFixed(1)} mm`}
                  </span>
                  <button
                    type="button"
                    onClick={applyCustomSize}
                    className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10.5px] font-semibold transition cursor-pointer"
                  >
                    Apply Size
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1.5 border-t border-[#323238]">
                <span className="text-[11px] text-zinc-400">Thermal DPI</span>
                <div className="flex gap-1">
                  {([203, 300] as const).map((dpi) => (
                    <button
                      key={dpi}
                      onClick={() => onUpdateDoc({ dpi })}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                        doc.dpi === dpi
                          ? 'bg-blue-600 text-white'
                          : 'bg-[#2c2c32] text-zinc-300 hover:bg-[#383840]'
                      }`}
                    >
                      {dpi}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Templates Dropdown */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'templates' ? null : 'templates')}
            className="h-7 px-2.5 rounded bg-[#27272c] hover:bg-[#323238] border border-[#3a3a42] text-[11px] font-medium text-zinc-200 flex items-center gap-1.5 shrink-0"
          >
            <LayoutTemplate className="w-3.5 h-3.5 text-zinc-400" />
            <span>Templates</span>
            <ChevronDown className="w-3 h-3 text-zinc-400" />
          </button>

          {openMenu === 'templates' && (
            <div className="absolute left-0 top-9 w-72 bg-[#232328] border border-[#3a3a42] rounded-lg shadow-2xl p-1.5 z-50">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                3" × 4" POS Starters
              </div>
              {POS_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => {
                    onLoadTemplate(tpl);
                    setOpenMenu(null);
                  }}
                  className="w-full px-2.5 py-2 rounded hover:bg-[#32323a] text-left flex items-start justify-between gap-2 transition"
                >
                  <div>
                    <div className="text-[12px] font-medium text-zinc-100">{tpl.name}</div>
                    <div className="text-[10.5px] text-zinc-400">{tpl.subtitle}</div>
                  </div>
                  <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#2c2c34] text-zinc-400 shrink-0 mt-0.5">
                    {tpl.category}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center: Undo/Redo, Zoom, Guides, Thermal Preview */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center bg-[#27272c] rounded border border-[#3a3a42] p-0.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1 rounded hover:bg-[#35353c] disabled:opacity-30 disabled:hover:bg-transparent text-zinc-200"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1 rounded hover:bg-[#35353c] disabled:opacity-30 disabled:hover:bg-transparent text-zinc-200"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="hidden md:flex items-center bg-[#27272c] rounded border border-[#3a3a42] px-1 py-0.5 gap-0.5">
          <button
            onClick={() => onZoomChange(Math.max(0.4, +(zoom - 0.15).toFixed(2)))}
            className="p-1 rounded hover:bg-[#35353c] text-zinc-300"
            title="Zoom Out (Ctrl+-)"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono text-zinc-200 w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => onZoomChange(Math.min(4, +(zoom + 0.15).toFixed(2)))}
            className="p-1 rounded hover:bg-[#35353c] text-zinc-300"
            title="Zoom In (Ctrl++)"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onFitZoom}
            className="p-1 rounded hover:bg-[#35353c] text-zinc-300 border-l border-[#3a3a42] ml-0.5 pl-1.5"
            title="Fit Page (Ctrl+0)"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center bg-[#27272c] rounded border border-[#3a3a42] p-0.5">
          <button
            onClick={() => onUpdateDoc({ showGrid: !doc.showGrid })}
            className={`p-1 rounded transition ${
              doc.showGrid ? 'bg-blue-600/30 text-blue-300' : 'text-zinc-400 hover:bg-[#35353c]'
            }`}
            title="Toggle Grid"
          >
            <Grid3x3 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onUpdateDoc({ showSafeMargin: !doc.showSafeMargin })}
            className={`p-1 rounded transition ${
              doc.showSafeMargin
                ? 'bg-emerald-600/25 text-emerald-300'
                : 'text-zinc-400 hover:bg-[#35353c]'
            }`}
            title="Toggle Safe Print Margin"
          >
            <Shield className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Thermal B&W Preview Toggle + Settings Popover */}
        <div className="relative flex items-center">
          <button
            onClick={() =>
              onThermalChange({ ...thermalPreview, enabled: !thermalPreview.enabled })
            }
            className={`h-7 px-2 rounded-l border text-[11px] font-medium flex items-center gap-1.5 transition ${
              thermalPreview.enabled
                ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                : 'bg-[#27272c] border-[#3a3a42] text-zinc-300 hover:bg-[#323238]'
            }`}
            title="Live 1-Bit Thermal B&W Preview"
          >
            <ScanEye className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Thermal B&amp;W</span>
          </button>
          <button
            onClick={() => setOpenMenu(openMenu === 'thermal' ? null : 'thermal')}
            className={`h-7 px-1 rounded-r border-y border-r text-zinc-400 hover:text-zinc-200 ${
              thermalPreview.enabled
                ? 'bg-amber-500/15 border-amber-500/60'
                : 'bg-[#27272c] border-[#3a3a42] hover:bg-[#323238]'
            }`}
            title="Thermal preview options"
          >
            <ChevronDown className="w-3 h-3" />
          </button>

          {openMenu === 'thermal' && (
            <div className="absolute right-0 top-9 w-60 bg-[#232328] border border-[#3a3a42] rounded-lg shadow-2xl p-3 z-50 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-200">
                  1-Bit Thermal Preview
                </span>
                <input
                  type="checkbox"
                  checked={thermalPreview.enabled}
                  onChange={(e) =>
                    onThermalChange({ ...thermalPreview, enabled: e.target.checked })
                  }
                  className="accent-amber-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10.5px] text-zinc-400">Dither Algorithm</label>
                <select
                  value={thermalPreview.ditherMode}
                  onChange={(e) =>
                    onThermalChange({
                      ...thermalPreview,
                      ditherMode: e.target.value as DitherMode,
                    })
                  }
                  className="w-full bg-[#1a1a1e] border border-[#3a3a42] rounded px-2 py-1 text-[11px] text-zinc-200 outline-none"
                >
                  <option value="threshold">Crisp Threshold (Best for text)</option>
                  <option value="floyd-steinberg">Floyd-Steinberg (Photos)</option>
                  <option value="atkinson">Atkinson (High contrast)</option>
                  <option value="ordered">Ordered Bayer 4×4</option>
                </select>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10.5px] text-zinc-400">
                  <span>Darkness Threshold</span>
                  <span className="font-mono text-zinc-200">{thermalPreview.threshold}</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={220}
                  value={thermalPreview.threshold}
                  onChange={(e) =>
                    onThermalChange({
                      ...thermalPreview,
                      threshold: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: File Open/Save, Export Menu, Print POS CTA */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onOpenJson}
          className="h-7 px-2 rounded bg-[#27272c] hover:bg-[#323238] border border-[#3a3a42] text-zinc-300 flex items-center gap-1 text-[11px]"
          title="Open .pos.json project"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Open</span>
        </button>
        <button
          onClick={onSaveJson}
          className="h-7 px-2 rounded bg-[#27272c] hover:bg-[#323238] border border-[#3a3a42] text-zinc-300 flex items-center gap-1 text-[11px]"
          title="Save .pos.json project (Ctrl+S)"
        >
          <Save className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Save</span>
        </button>

        {/* Export Dropdown */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'export' ? null : 'export')}
            className="h-7 px-2.5 rounded bg-[#27272c] hover:bg-[#323238] border border-[#3a3a42] text-zinc-200 flex items-center gap-1 text-[11px] font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
            <ChevronDown className="w-3 h-3 text-zinc-400" />
          </button>

          {openMenu === 'export' && (
            <div className="absolute right-0 top-9 w-56 bg-[#232328] border border-[#3a3a42] rounded-lg shadow-2xl p-1.5 z-50 space-y-0.5">
              <button
                onClick={() => {
                  onExportPng(203, false);
                  setOpenMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded hover:bg-[#32323a] text-left text-[11.5px] text-zinc-200 flex items-center gap-2"
              >
                <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
                PNG — 203 DPI (Thermal)
              </button>
              <button
                onClick={() => {
                  onExportPng(300, false);
                  setOpenMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded hover:bg-[#32323a] text-left text-[11.5px] text-zinc-200 flex items-center gap-2"
              >
                <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                PNG — 300 DPI (HD)
              </button>
              <button
                onClick={() => {
                  onExportPng(203, true);
                  setOpenMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded hover:bg-[#32323a] text-left text-[11.5px] text-zinc-200 flex items-center gap-2"
              >
                <ScanEye className="w-3.5 h-3.5 text-amber-400" />
                PNG — 1-Bit Thermal B&amp;W
              </button>
              <div className="my-1 border-t border-[#323238]" />
              <button
                onClick={() => {
                  onExportEscPos();
                  setOpenMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded hover:bg-[#32323a] text-left text-[11.5px] text-zinc-200 flex items-center gap-2"
              >
                <FileCode2 className="w-3.5 h-3.5 text-purple-400" />
                Raw ESC/POS (.bin)
              </button>
              <button
                onClick={() => {
                  onExportTspl();
                  setOpenMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded hover:bg-[#32323a] text-left text-[11.5px] text-zinc-200 flex items-center gap-2"
              >
                <FileCode2 className="w-3.5 h-3.5 text-cyan-400" />
                Label TSPL2 (.tspl)
              </button>
            </div>
          )}
        </div>

        <button
          onClick={onOpenPrint}
          className="h-7 px-3 rounded bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-[11.5px] font-semibold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          title="Print to POS Machine (Ctrl+P)"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print POS</span>
        </button>
      </div>
    </header>
  );
};
