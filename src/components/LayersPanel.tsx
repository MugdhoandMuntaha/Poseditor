import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Barcode,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Minus,
  Plus,
  QrCode,
  ReceiptText,
  Square,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import type { Layer, LayerType } from '../types/editor';

interface LayersPanelProps {
  layers: Layer[];
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>) => void;
  onReorderByIds: (dragId: string, targetId: string) => void;
  onMoveZ: (ids: string[], action: 'front' | 'back' | 'forward' | 'backward') => void;
  onDuplicate: (ids: string[]) => void;
  onDelete: () => void;
  onQuickAdd: (type: LayerType) => void;
}

const TYPE_ICON: Record<LayerType, React.FC<{ className?: string }>> = {
  text: Type,
  barcode: Barcode,
  qr: QrCode,
  image: ImageIcon,
  shape: Square,
  line: Minus,
  table: ReceiptText,
};

export const LayersPanel: React.FC<LayersPanelProps> = ({
  layers,
  selectedIds,
  onSelectIds,
  onUpdateLayer,
  onReorderByIds,
  onMoveZ,
  onDuplicate,
  onDelete,
  onQuickAdd,
}) => {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);

  // Display top-most layer first (Photoshop convention)
  const displayLayers = [...layers].reverse();

  return (
    <div className="flex flex-col min-h-0 h-[42%]">
      <div className="h-8 px-3 bg-[#252529] border-b border-[#323238] flex items-center justify-between shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
          Layers
        </span>
        <span className="text-[10px] font-mono text-zinc-500">{layers.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {displayLayers.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 text-[11px] text-zinc-500">
            <p>No layers yet.</p>
            <p className="text-[10px] mt-1">Pick a tool on the left or click + below.</p>
          </div>
        ) : (
          displayLayers.map((layer) => {
            const Icon = TYPE_ICON[layer.type];
            const isSelected = selectedIds.includes(layer.id);
            const isDropTarget = dropTargetId === layer.id && dragId !== layer.id;

            return (
              <div
                key={layer.id}
                draggable={renamingId !== layer.id}
                onDragStart={() => setDragId(layer.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetId(layer.id);
                }}
                onDragLeave={() => {
                  if (dropTargetId === layer.id) setDropTargetId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragId && dragId !== layer.id) {
                    onReorderByIds(dragId, layer.id);
                  }
                  setDragId(null);
                  setDropTargetId(null);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setDropTargetId(null);
                }}
                onClick={(e) => {
                  if (e.shiftKey) {
                    onSelectIds(
                      isSelected
                        ? selectedIds.filter((id) => id !== layer.id)
                        : [...selectedIds, layer.id]
                    );
                  } else {
                    onSelectIds([layer.id]);
                  }
                }}
                onDoubleClick={() => setRenamingId(layer.id)}
                className={`group flex items-center gap-1.5 px-1.5 py-1.5 rounded text-[11px] cursor-pointer transition border ${
                  isSelected
                    ? 'bg-blue-600/20 border-blue-500/50 text-zinc-100'
                    : 'bg-transparent border-transparent hover:bg-[#2a2a31] text-zinc-300'
                } ${isDropTarget ? 'border-t-blue-400 border-t-2' : ''} ${
                  !layer.visible ? 'opacity-45' : ''
                }`}
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateLayer(layer.id, { visible: !layer.visible });
                  }}
                  className="p-0.5 text-zinc-400 hover:text-zinc-100 shrink-0"
                  title={layer.visible ? 'Hide layer' : 'Show layer'}
                >
                  {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>

                <div className="w-5 h-5 rounded bg-[#18181b] border border-[#36363e] flex items-center justify-center shrink-0">
                  <Icon className="w-3 h-3 text-zinc-300" />
                </div>

                {renamingId === layer.id ? (
                  <input
                    autoFocus
                    value={layer.name}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateLayer(layer.id, { name: e.target.value })}
                    onBlur={() => setRenamingId(null)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter' || e.key === 'Escape') setRenamingId(null);
                    }}
                    className="flex-1 min-w-0 bg-[#18181b] border border-blue-500 rounded px-1 py-0.5 text-[11px] text-white outline-none"
                  />
                ) : (
                  <span className="flex-1 min-w-0 truncate">{layer.name}</span>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateLayer(layer.id, { locked: !layer.locked });
                  }}
                  className={`p-0.5 shrink-0 transition ${
                    layer.locked
                      ? 'text-amber-400'
                      : 'text-zinc-600 opacity-0 group-hover:opacity-100 hover:text-zinc-200'
                  }`}
                  title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                >
                  {layer.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Layers Footer Actions */}
      <div className="h-8 px-2 bg-[#252529] border-t border-[#323238] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => onQuickAdd('text')}
            className="p-1.5 rounded hover:bg-[#32323a] text-zinc-300"
            title="Add Text Layer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onMoveZ(selectedIds, 'forward')}
            disabled={selectedIds.length === 0}
            className="p-1.5 rounded hover:bg-[#32323a] text-zinc-300 disabled:opacity-30"
            title="Move Up"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onMoveZ(selectedIds, 'backward')}
            disabled={selectedIds.length === 0}
            className="p-1.5 rounded hover:bg-[#32323a] text-zinc-300 disabled:opacity-30"
            title="Move Down"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => onDuplicate(selectedIds)}
            disabled={selectedIds.length === 0}
            className="p-1.5 rounded hover:bg-[#32323a] text-zinc-300 disabled:opacity-30"
            title="Duplicate Selected (Ctrl+D)"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onDelete}
            disabled={selectedIds.length === 0}
            className="p-1.5 rounded hover:bg-[#32323a] text-zinc-300 hover:text-rose-400 disabled:opacity-30"
            title="Delete Selected"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
