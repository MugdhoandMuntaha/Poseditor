import React from 'react';
import type { DocumentConfig } from '../types/editor';

interface PrintOutputFrameProps {
  doc: DocumentConfig;
  imageDataUrl: string | null;
  copies: number;
}

/**
 * Hidden on screen, isolated exclusively during @media print at exact physical inches.
 */
export const PrintOutputFrame: React.FC<PrintOutputFrameProps> = ({
  doc,
  imageDataUrl,
  copies,
}) => {
  if (!imageDataUrl) return null;
  const count = Math.max(1, Math.min(50, Math.round(copies)));

  return (
    <div id="pos-print-root">
      <style>{`
        @media print {
          @page {
            size: ${doc.widthIn}in ${doc.heightIn}in;
            margin: 0mm;
          }
        }
      `}</style>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="pos-print-page"
          style={{
            width: `${doc.widthIn}in`,
            height: `${doc.heightIn}in`,
          }}
        >
          <img
            src={imageDataUrl}
            alt={`POS Page ${idx + 1}`}
            style={{
              width: `${doc.widthIn}in`,
              height: `${doc.heightIn}in`,
            }}
          />
        </div>
      ))}
    </div>
  );
};
