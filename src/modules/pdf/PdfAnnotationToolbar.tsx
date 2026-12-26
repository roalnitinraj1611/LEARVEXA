import React from 'react';
import {
  Hand,
  PenTool,
  Highlighter,
  Underline,
  Square,
  Type,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Download,
} from 'lucide-react';
import { PdfAnnotationTool } from '../../core/types';

interface PdfAnnotationToolbarProps {
  activeTool: PdfAnnotationTool;
  activeColor: string;
  strokeSize: 'thin' | 'medium' | 'thick';
  pageAnnotationCount: number;
  totalAnnotationCount: number;
  canUndo: boolean;
  canRedo: boolean;
  isExporting: boolean;
  onSelectTool: (tool: PdfAnnotationTool) => void;
  onSelectColor: (color: string) => void;
  onSelectStrokeSize: (size: 'thin' | 'medium' | 'thick') => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearPage: () => void;
  onExportEditedPdf: () => void;
}

const TOOL_BUTTONS: Array<{
  id: PdfAnnotationTool;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'hand', label: 'Scroll', icon: Hand },
  { id: 'pen', label: 'Pen', icon: PenTool },
  { id: 'highlighter', label: 'Highlight', icon: Highlighter },
  { id: 'underline', label: 'Line', icon: Underline },
  { id: 'rect', label: 'Box', icon: Square },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
];

const COLOR_SWATCHES = [
  { hex: '#FACC15', name: 'Yellow' },
  { hex: '#00D68F', name: 'Green' },
  { hex: '#438BFF', name: 'Blue' },
  { hex: '#FB7185', name: 'Coral Red' },
  { hex: '#F5F7F7', name: 'White' },
];

export const PdfAnnotationToolbar: React.FC<PdfAnnotationToolbarProps> = ({
  activeTool,
  activeColor,
  strokeSize,
  pageAnnotationCount,
  totalAnnotationCount,
  canUndo,
  canRedo,
  isExporting,
  onSelectTool,
  onSelectColor,
  onSelectStrokeSize,
  onUndo,
  onRedo,
  onClearPage,
  onExportEditedPdf,
}) => {
  return (
    <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3 space-y-2.5">
      {/* Row 1: Tool Buttons + Undo/Redo/Clear/Export */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5">
          {TOOL_BUTTONS.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSelectTool(tool.id)}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap border transition-colors ${
                  active
                    ? tool.id === 'eraser'
                      ? 'bg-red-500/15 border-red-500/50 text-red-400 font-semibold'
                      : 'bg-[#00D68F] border-[#00D68F] text-[#050607] font-semibold'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-35 inline-flex items-center justify-center"
            title="Undo"
            aria-label="Undo annotation"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-35 inline-flex items-center justify-center"
            title="Redo"
            aria-label="Redo annotation"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={pageAnnotationCount === 0}
            onClick={onClearPage}
            className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-red-400 disabled:opacity-35 inline-flex items-center gap-1"
            title="Clear annotations on current page"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear Page</span>
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={onExportEditedPdf}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#438BFF] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {isExporting
              ? 'Saving PDF...'
              : `Export Edited PDF${totalAnnotationCount > 0 ? ` (${totalAnnotationCount})` : ''}`}
          </button>
        </div>
      </div>

      {/* Row 2: Color Swatches, Stroke Thickness, and Active Mode Hint */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#929B9B] mr-1">Ink:</span>
            {COLOR_SWATCHES.map((swatch) => {
              const selected = activeColor === swatch.hex;
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => onSelectColor(swatch.hex)}
                  aria-label={`Ink color ${swatch.name}`}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    selected
                      ? 'border-white scale-110 ring-2 ring-[#00D68F]/50'
                      : 'border-white/20 hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
              );
            })}
          </div>

          <div className="inline-flex p-0.5 rounded-xl bg-[#0D1012] border border-white/[0.08]">
            {(
              [
                { id: 'thin', label: 'Thin' },
                { id: 'medium', label: 'Med' },
                { id: 'thick', label: 'Thick' },
              ] as const
            ).map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => onSelectStrokeSize(sz.id)}
                className={`min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium ${
                  strokeSize === sz.id
                    ? 'bg-[#121719] text-[#00D68F] font-semibold'
                    : 'text-[#929B9B]'
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-[#929B9B]">
          {activeTool === 'hand'
            ? 'Scroll mode active — pick Pen, Highlight, Line, Box, or Text to draw on page.'
            : activeTool === 'text'
            ? 'Tap anywhere on the PDF page to place a text note.'
            : activeTool === 'eraser'
            ? 'Tap or drag across any drawing, highlight, or note to erase it.'
            : `Draw directly on page ${pageAnnotationCount > 0 ? `(${pageAnnotationCount} marks saved offline)` : '— saved automatically offline'}.`}
        </p>
      </div>
    </div>
  );
};
