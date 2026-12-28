import React, { useMemo } from 'react';
import type { DocumentConfig } from '../types/editor';
import { inToScreenPx, MM_PER_INCH } from '../utils/units';

interface RulerProps {
  doc: DocumentConfig;
  zoom: number;
  originOffsetPx: number;
  cursorPosIn: number | null;
  lengthPx: number;
}

function getTickConfig(unit: DocumentConfig['unit'], dpi: number, zoom: number) {
  if (unit === 'mm') {
    const pxPerMm = inToScreenPx(1 / MM_PER_INCH, zoom);
    const major = pxPerMm * 10 >= 38 ? 10 : pxPerMm * 20 >= 38 ? 20 : 25;
    const minor = major === 10 ? 2 : 5;
    return { major, minor, unitToIn: 1 / MM_PER_INCH, suffix: '' };
  }
  if (unit === 'px') {
    const pxPerDot = inToScreenPx(1 / dpi, zoom);
    const major = pxPerDot * 100 >= 40 ? 100 : pxPerDot * 200 >= 40 ? 200 : 250;
    const minor = major / 4;
    return { major, minor, unitToIn: 1 / dpi, suffix: '' };
  }
  // inches
  const pxPerIn = inToScreenPx(1, zoom);
  const major = pxPerIn >= 60 ? 0.5 : 1;
  const minor = major === 0.5 ? 0.125 : 0.25;
  return { major, minor, unitToIn: 1, suffix: '' };
}

export const HorizontalRuler: React.FC<RulerProps> = ({
  doc,
  zoom,
  originOffsetPx,
  cursorPosIn,
  lengthPx,
}) => {
  const ticks = useMemo(() => {
    const cfg = getTickConfig(doc.unit, doc.dpi, zoom);
    const docMaxUnit = doc.widthIn / cfg.unitToIn;
    const startUnit = Math.floor(-originOffsetPx / inToScreenPx(cfg.unitToIn, zoom) / cfg.minor) * cfg.minor - cfg.minor;
    const endUnit = Math.ceil((lengthPx - originOffsetPx) / inToScreenPx(cfg.unitToIn, zoom) / cfg.minor) * cfg.minor + cfg.minor;

    const result: Array<{ pos: number; label?: string; isMajor: boolean; inPage: boolean }> = [];
    const safeStart = Math.max(-docMaxUnit * 2, startUnit);
    const safeEnd = Math.min(docMaxUnit * 3, endUnit);

    let guard = 0;
    for (let u = safeStart; u <= safeEnd && guard < 300; u += cfg.minor) {
      guard++;
      const cleanU = Math.round(u * 1000) / 1000;
      const inches = cleanU * cfg.unitToIn;
      const pos = originOffsetPx + inToScreenPx(inches, zoom);
      if (pos < -10 || pos > lengthPx + 10) continue;
      const rem = Math.abs(cleanU / cfg.major - Math.round(cleanU / cfg.major));
      const isMajor = rem < 0.001;
      let label: string | undefined;
      if (isMajor) {
        if (doc.unit === 'in') {
          label = Number.isInteger(cleanU) ? `${cleanU}"` : `${cleanU.toFixed(1)}`;
        } else {
          label = `${Math.round(cleanU)}`;
        }
      }
      result.push({
        pos,
        label,
        isMajor,
        inPage: inches >= -0.001 && inches <= doc.widthIn + 0.001,
      });
    }
    return result;
  }, [doc.unit, doc.dpi, doc.widthIn, zoom, originOffsetPx, lengthPx]);

  const cursorPx =
    cursorPosIn !== null ? originOffsetPx + inToScreenPx(cursorPosIn, zoom) : null;

  return (
    <div className="relative h-5 bg-[#1b1b1f] border-b border-[#323238] overflow-hidden select-none shrink-0">
      {/* Paper extent highlight */}
      <div
        className="absolute top-0 bottom-0 bg-[#27272d]"
        style={{
          left: `${originOffsetPx}px`,
          width: `${inToScreenPx(doc.widthIn, zoom)}px`,
        }}
      />
      {ticks.map((t, i) => (
        <div
          key={i}
          className="absolute top-0 bottom-0"
          style={{ left: `${t.pos}px` }}
        >
          <div
            className={`absolute bottom-0 left-0 w-px ${
              t.isMajor
                ? t.inPage
                  ? 'h-3.5 bg-zinc-400'
                  : 'h-3 bg-zinc-600'
                : 'h-1.5 bg-zinc-600'
            }`}
          />
          {t.label && (
            <span
              className={`absolute top-0.5 left-1 text-[9px] font-mono leading-none ${
                t.inPage ? 'text-zinc-300' : 'text-zinc-500'
              }`}
            >
              {t.label}
            </span>
          )}
        </div>
      ))}
      {cursorPx !== null && (
        <div
          className="absolute top-0 bottom-0 w-px bg-rose-500 pointer-events-none"
          style={{ left: `${cursorPx}px` }}
        />
      )}
    </div>
  );
};

export const VerticalRuler: React.FC<RulerProps> = ({
  doc,
  zoom,
  originOffsetPx,
  cursorPosIn,
  lengthPx,
}) => {
  const ticks = useMemo(() => {
    const cfg = getTickConfig(doc.unit, doc.dpi, zoom);
    const docMaxUnit = doc.heightIn / cfg.unitToIn;
    const startUnit = Math.floor(-originOffsetPx / inToScreenPx(cfg.unitToIn, zoom) / cfg.minor) * cfg.minor - cfg.minor;
    const endUnit = Math.ceil((lengthPx - originOffsetPx) / inToScreenPx(cfg.unitToIn, zoom) / cfg.minor) * cfg.minor + cfg.minor;

    const result: Array<{ pos: number; label?: string; isMajor: boolean; inPage: boolean }> = [];
    const safeStart = Math.max(-docMaxUnit * 2, startUnit);
    const safeEnd = Math.min(docMaxUnit * 3, endUnit);

    let guard = 0;
    for (let u = safeStart; u <= safeEnd && guard < 300; u += cfg.minor) {
      guard++;
      const cleanU = Math.round(u * 1000) / 1000;
      const inches = cleanU * cfg.unitToIn;
      const pos = originOffsetPx + inToScreenPx(inches, zoom);
      if (pos < -10 || pos > lengthPx + 10) continue;
      const rem = Math.abs(cleanU / cfg.major - Math.round(cleanU / cfg.major));
      const isMajor = rem < 0.001;
      let label: string | undefined;
      if (isMajor) {
        if (doc.unit === 'in') {
          label = Number.isInteger(cleanU) ? `${cleanU}"` : `${cleanU.toFixed(1)}`;
        } else {
          label = `${Math.round(cleanU)}`;
        }
      }
      result.push({
        pos,
        label,
        isMajor,
        inPage: inches >= -0.001 && inches <= doc.heightIn + 0.001,
      });
    }
    return result;
  }, [doc.unit, doc.dpi, doc.heightIn, zoom, originOffsetPx, lengthPx]);

  const cursorPx =
    cursorPosIn !== null ? originOffsetPx + inToScreenPx(cursorPosIn, zoom) : null;

  return (
    <div className="relative w-5 bg-[#1b1b1f] border-r border-[#323238] overflow-hidden select-none shrink-0">
      <div
        className="absolute left-0 right-0 bg-[#27272d]"
        style={{
          top: `${originOffsetPx}px`,
          height: `${inToScreenPx(doc.heightIn, zoom)}px`,
        }}
      />
      {ticks.map((t, i) => (
        <div
          key={i}
          className="absolute left-0 right-0"
          style={{ top: `${t.pos}px` }}
        >
          <div
            className={`absolute top-0 right-0 h-px ${
              t.isMajor
                ? t.inPage
                  ? 'w-3.5 bg-zinc-400'
                  : 'w-3 bg-zinc-600'
                : 'w-1.5 bg-zinc-600'
            }`}
          />
          {t.label && (
            <span
              className={`absolute left-0.5 top-1 text-[9px] font-mono leading-none ${
                t.inPage ? 'text-zinc-300' : 'text-zinc-500'
              }`}
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              {t.label}
            </span>
          )}
        </div>
      ))}
      {cursorPx !== null && (
        <div
          className="absolute left-0 right-0 h-px bg-rose-500 pointer-events-none"
          style={{ top: `${cursorPx}px` }}
        />
      )}
    </div>
  );
};
