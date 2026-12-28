import React from 'react';
import {
  Barcode,
  Hand,
  ImagePlus,
  Minus,
  MousePointer2,
  QrCode,
  ReceiptText,
  Square,
  Type,
} from 'lucide-react';
import type { ToolType } from '../types/editor';

interface ToolRailProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  onTriggerImageUpload: () => void;
}

const TOOLS: Array<{
  id: ToolType;
  label: string;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
  dividerAfter?: boolean;
}> = [
  { id: 'select', label: 'Select / Move', shortcut: 'V', icon: MousePointer2 },
  { id: 'hand', label: 'Pan Canvas', shortcut: 'H', icon: Hand, dividerAfter: true },
  { id: 'text', label: 'Text', shortcut: 'T', icon: Type },
  { id: 'barcode', label: 'Barcode', shortcut: 'B', icon: Barcode },
  { id: 'qr', label: 'QR Code', shortcut: 'Q', icon: QrCode },
  { id: 'image', label: 'Image / Logo', shortcut: 'I', icon: ImagePlus },
  { id: 'rect', label: 'Shape / Box', shortcut: 'R', icon: Square },
  { id: 'line', label: 'Divider Line', shortcut: 'L', icon: Minus },
  { id: 'table', label: 'POS Item Table', shortcut: 'G', icon: ReceiptText },
];

export const ToolRail: React.FC<ToolRailProps> = ({
  activeTool,
  onSelectTool,
  onTriggerImageUpload,
}) => {
  return (
    <aside className="w-12 bg-[#1f1f23] border-r border-[#323238] flex flex-col items-center py-2 gap-1 shrink-0 z-20">
      {TOOLS.map((tool) => {
        const Icon = tool.icon;
        const isActive = activeTool === tool.id;
        return (
          <React.Fragment key={tool.id}>
            <button
              onClick={() => {
                if (tool.id === 'image') {
                  onTriggerImageUpload();
                } else {
                  onSelectTool(tool.id);
                }
              }}
              title={`${tool.label} (${tool.shortcut})`}
              className={`group relative w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:bg-[#2d2d34] hover:text-zinc-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span
                className={`absolute bottom-0.5 right-1 text-[8px] font-mono leading-none ${
                  isActive ? 'text-blue-100' : 'text-zinc-500 group-hover:text-zinc-300'
                }`}
              >
                {tool.shortcut}
              </span>
            </button>
            {tool.dividerAfter && <div className="w-6 h-px bg-[#323238] my-1" />}
          </React.Fragment>
        );
      })}
    </aside>
  );
};
