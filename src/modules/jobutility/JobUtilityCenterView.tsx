import React, { useState } from 'react';
import {
  FileText,
  Crop,
  Minimize2,
  SlidersHorizontal,
  PenTool,
  LayoutGrid,
  FileType2,
  BookOpen,
  Images,
  Scissors,
  FolderLock,
  CheckSquare,
  ChevronLeft,
  ArrowUpRight,
} from 'lucide-react';
import {
  AppDatabaseState,
  ApplicationChecklistItem,
  GovtPhotoPreset,
  JobDocumentRecord,
  JobUtilityToolId,
  NavSection,
  ResumeProfile,
} from '../../core/types';
import { ResumeBuilderTool } from './tools/ResumeBuilderTool';
import { ImageToolsView } from './tools/ImageToolsView';
import { DocumentToolsView } from './tools/DocumentToolsView';
import {
  ApplicationChecklistTool,
  JobDocsManagerTool,
} from './tools/JobDocsAndChecklistView';

interface JobUtilityCenterViewProps {
  db: AppDatabaseState;
  onNavigate: (section: NavSection) => void;
  onSaveResume: (profile: ResumeProfile) => void;
  onDeleteResume: (id: string) => void;
  onSavePreset: (preset: GovtPhotoPreset) => void;
  onDeletePreset: (id: string) => void;
  onAddJobDoc: (doc: JobDocumentRecord) => void;
  onUpdateJobDoc: (doc: JobDocumentRecord) => void;
  onDeleteJobDoc: (id: string) => void;
  onSaveChecklist: (items: ApplicationChecklistItem[]) => void;
}

const TOOL_CARDS: Array<{
  id: Exclude<JobUtilityToolId, 'hub'>;
  number: string;
  title: string;
  instruction: string;
  accent: 'emerald' | 'blue';
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'resume',
    number: '01',
    title: 'Resume Builder',
    instruction: 'Build multi-profile govt & private resumes across 5 templates and export print-ready A4 PDFs.',
    accent: 'emerald',
    icon: FileText,
  },
  {
    id: 'photo-resize',
    number: '02',
    title: 'Photo Resize',
    instruction: 'Crop, rotate, apply editable exam presets, and resize photos to exact pixel dimensions.',
    accent: 'blue',
    icon: Crop,
  },
  {
    id: 'photo-compress',
    number: '03',
    title: 'Photo KB Compressor',
    instruction: 'Compress photos to 10–200 KB or custom limits with real size verification and repeat passes.',
    accent: 'emerald',
    icon: Minimize2,
  },
  {
    id: 'photo-enhance',
    number: '04',
    title: 'Photo Enhancer',
    instruction: 'Adjust brightness, contrast, sharpness, noise reduction, and clarity with before/after preview.',
    accent: 'blue',
    icon: SlidersHorizontal,
  },
  {
    id: 'signature-resize',
    number: '05',
    title: 'Signature Resize',
    instruction: 'Crop scan borders, apply a clean white background, resize by pixels, and compress to JPG.',
    accent: 'emerald',
    icon: PenTool,
  },
  {
    id: 'image-a4',
    number: '06',
    title: 'Image to A4 PDF',
    instruction: 'Place two or more photos on a single vertical or horizontal white A4 page for PDF, JPG, or PNG.',
    accent: 'blue',
    icon: LayoutGrid,
  },
  {
    id: 'doc-to-pdf',
    number: '07',
    title: 'DOC to PDF',
    instruction: 'Convert .docx files offline into multi-page A4 PDFs while checking legacy .doc compatibility.',
    accent: 'emerald',
    icon: FileType2,
  },
  {
    id: 'pdf-reader',
    number: '08',
    title: 'PDF Reader',
    instruction: 'Open local PDFs offline with zoom, full-text search, bookmarks, rename, print, and page resume.',
    accent: 'blue',
    icon: BookOpen,
  },
  {
    id: 'image-to-pdf',
    number: '09',
    title: 'Image to PDF',
    instruction: 'Select and reorder multiple photos into a multi-page A4 portrait or landscape PDF.',
    accent: 'emerald',
    icon: Images,
  },
  {
    id: 'pdf-tools',
    number: '10',
    title: 'PDF Tools',
    instruction: 'Merge, split, extract, reorder, rotate, compress PDFs, and export pages as PNG or JPG.',
    accent: 'blue',
    icon: Scissors,
  },
  {
    id: 'job-docs',
    number: '11',
    title: 'Job Documents Manager',
    instruction: 'Organize certificates, IDs, photos, and resumes locally by category with search and preview.',
    accent: 'emerald',
    icon: FolderLock,
  },
  {
    id: 'checklist',
    number: '12',
    title: 'Application Checklist',
    instruction: 'Track verified documents and fee checks manually before submitting any recruitment form.',
    accent: 'blue',
    icon: CheckSquare,
  },
];

export const JobUtilityCenterView: React.FC<JobUtilityCenterViewProps> = ({
  db,
  onNavigate,
  onSaveResume,
  onDeleteResume,
  onSavePreset,
  onDeletePreset,
  onAddJobDoc,
  onUpdateJobDoc,
  onDeleteJobDoc,
  onSaveChecklist,
}) => {
  const [activeTool, setActiveTool] = useState<JobUtilityToolId>('hub');

  const activeCard = TOOL_CARDS.find((c) => c.id === activeTool);

  const handleOpenTool = (id: Exclude<JobUtilityToolId, 'hub'>) => {
    if (id === 'pdf-reader') {
      onNavigate('pdf');
      return;
    }
    setActiveTool(id);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="space-y-1">
          {activeTool !== 'hub' && (
            <button
              type="button"
              onClick={() => setActiveTool('hub')}
              className="text-xs font-medium text-[#00D68F] hover:underline inline-flex items-center gap-1 mb-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back to Government Job Utility Center
            </button>
          )}
          <h1 className="text-2xl font-semibold text-[#F5F7F7]">
            {activeCard ? activeCard.title : 'Government Job Utility Center'}
          </h1>
          <p className="text-sm text-[#929B9B]">
            {activeCard
              ? activeCard.instruction
              : 'Offline-first toolkit for resumes, exam photos, signatures, A4 PDFs, DOCX conversion, and document management.'}
          </p>
        </div>

        {activeTool === 'hub' && (
          <div className="text-xs text-[#929B9B] font-mono tabular-nums whitespace-nowrap">
            {db.resumeProfiles.length} resume(s) · {db.jobDocuments.length} saved doc(s) ·{' '}
            {db.applicationChecklist.filter((i) => i.completed).length}/
            {db.applicationChecklist.length} checklist
          </div>
        )}
      </div>

      {/* Hub Grid of 12 Tool Cards */}
      {activeTool === 'hub' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TOOL_CARDS.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => handleOpenTool(tool.id)}
                className="text-left rounded-2xl bg-[#121719] border border-white/[0.08] p-5 hover:border-[#00D68F]/50 hover:bg-[#151B1E] transition-colors flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                        tool.accent === 'emerald'
                          ? 'bg-[#00D68F]/12 border-[#00D68F]/30 text-[#00D68F]'
                          : 'bg-[#438BFF]/12 border-[#438BFF]/30 text-[#438BFF]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#929B9B]">
                      {tool.number}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-base font-semibold text-[#F5F7F7] group-hover:text-[#00D68F] transition-colors">
                      {tool.title}
                    </h2>
                    <p className="mt-1.5 text-xs text-[#929B9B] leading-relaxed">
                      {tool.instruction}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-white/[0.06] text-xs font-medium text-[#F5F7F7]">
                  <span>Open Tool</span>
                  <ArrowUpRight className="w-4 h-4 text-[#00D68F]" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {activeTool === 'resume' && (
        <ResumeBuilderTool
          profiles={db.resumeProfiles}
          onSaveProfile={onSaveResume}
          onDeleteProfile={onDeleteResume}
          onSaveToJobDocs={onAddJobDoc}
        />
      )}

      {(activeTool === 'photo-resize' ||
        activeTool === 'photo-compress' ||
        activeTool === 'photo-enhance' ||
        activeTool === 'signature-resize') && (
        <ImageToolsView
          mode={activeTool}
          presets={db.govtPresets}
          onSavePreset={onSavePreset}
          onDeletePreset={onDeletePreset}
          onSaveToJobDocs={onAddJobDoc}
        />
      )}

      {(activeTool === 'image-a4' ||
        activeTool === 'doc-to-pdf' ||
        activeTool === 'image-to-pdf' ||
        activeTool === 'pdf-tools') && (
        <DocumentToolsView
          mode={activeTool}
          onSaveToJobDocs={onAddJobDoc}
        />
      )}

      {activeTool === 'job-docs' && (
        <JobDocsManagerTool
          documents={db.jobDocuments}
          onAddDoc={onAddJobDoc}
          onUpdateDoc={onUpdateJobDoc}
          onDeleteDoc={onDeleteJobDoc}
        />
      )}

      {activeTool === 'checklist' && (
        <ApplicationChecklistTool
          items={db.applicationChecklist}
          onSaveAll={onSaveChecklist}
        />
      )}
    </div>
  );
};
