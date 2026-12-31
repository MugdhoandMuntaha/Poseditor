# POS Studio — 3" × 4" Thermal POS Page Editor

A Photoshop-style thermal POS printing page editor built with React, TypeScript, Vite, and Tailwind CSS.

## Features

- **Photoshop-style canvas editor**: Drag, resize, rotate, marquee multi-select, magnetic smart guides, rulers (`in` / `mm` / `px`), zoom/pan, layers panel with drag reordering, undo/redo, and `.pos.json` project save/load.
- **Custom paper sizes**: Presets (`3"×4" POS`, `4"×3" Landscape`, `4"×6" Shipping Label`, `3"×6" Long Receipt`, `58×100 mm`, `50×30 mm`) plus custom width/height in inches or millimeters (`203` / `300` DPI).
- **POS elements & templates**: Text (with inverted thermal header banners), barcodes (`CODE128`, `EAN13`, `UPC`, `CODE39`, `ITF14`), QR codes, images with dithering/threshold controls, shapes, dividers, and an editable receipt item table with word-wrapping product names, per-item/table-wide **Price N/A**, and **Total Display** (`Auto`, `Custom Total`, `Sum Prices`).
- **Live 1-bit Thermal B&W preview**: Crisp threshold, Floyd-Steinberg, Atkinson, and ordered Bayer dithering preview.
- **Flexible POS printing & export**:
  - **POS Driver Print** (`Ctrl+P`) at exact physical dimensions with zero margins.
  - **Direct ESC/POS** via WebUSB, WebSerial, or raw `.bin` export.
  - **TSPL2 label export** (`.tspl`) and `203 DPI` / `300 DPI` / `1-Bit B&W` PNG export.

## Getting Started

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```
