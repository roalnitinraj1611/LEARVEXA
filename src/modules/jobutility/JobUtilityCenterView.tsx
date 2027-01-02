import React, { useState } from 'react';
import {
  FileText,
  Crop,
  PenTool,
  FileType2,
  Images,
  Scissors,
  FolderLock,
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
import { ProBadge } from '../../components/ProBadge';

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
  isPro?: boolean;
}> = [
  {
    id: 'resume',
    number: '01',
    title: 'Resume Builder',
    instruction: 'Build multi-profile govt & private resumes across 5 templates and export print-ready A4 PDFs.',
    accent: 'emerald',
    icon: FileText,
    isPro: true,
  },
  {
    id: 'photo-resize',
    number: '02',
    title: 'Photo Studio',
    instruction: 'All-in-One crop, resize, KB compressor, photo enhancer, and exam Name & Date stamp.',
    accent: 'blue',
    icon: Crop,
    isPro: true,
  },
  {
    id: 'signature-resize',
    number: '03',
    title: 'Signature Resize',
    instruction: 'Crop scan borders, apply a clean white background, resize by pixels, and compress to JPG.',
    accent: 'emerald',
    icon: PenTool,
    isPro: true,
  },
  {
    id: 'image-to-pdf',
    number: '04',
    title: 'Image to PDF & A4',
    instruction: 'Combine photos into a multi-page PDF or place multiple images on a single A4 sheet.',
    accent: 'blue',
    icon: Images,
    isPro: true,
  },
  {
    id: 'doc-to-pdf',
    number: '05',
    title: 'DOC to PDF',
    instruction: 'Convert .docx files offline into multi-page A4 PDFs while checking legacy .doc compatibility.',
    accent: 'emerald',
    icon: FileType2,
    isPro: true,
  },
  {
    id: 'pdf-tools',
    number: '06',
    title: 'PDF Tools',
    instruction: 'Merge, split, extract, delete, reorder, rotate, compress, watermark, number pages & export JPG/PNG.',
    accent: 'blue',
    icon: Scissors,
    isPro: true,
  },
  {
    id: 'job-docs',
    number: '07',
    title: 'Docs & Checklist',
    instruction: 'Store certificates, IDs, and resumes locally alongside your recruitment application checklist.',
    accent: 'emerald',
    icon: FolderLock,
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

  const activeCard = (() => {
    if (activeTool === 'photo-compress' || activeTool === 'photo-enhance') {
      return TOOL_CARDS.find((c) => c.id === 'photo-resize');
    }
    if (activeTool === 'image-a4') {
      return TOOL_CARDS.find((c) => c.id === 'image-to-pdf');
    }
    if (activeTool === 'checklist') {
      return TOOL_CARDS.find((c) => c.id === 'job-docs');
    }
    return TOOL_CARDS.find((c) => c.id === activeTool);
  })();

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
              Back to Job Utility
            </button>
          )}
          <h1 className="text-2xl font-semibold text-[#F5F7F7] flex items-center gap-2 flex-wrap">
            <span>{activeCard ? activeCard.title : 'Job Utility'}</span>
            {activeCard?.isPro && <ProBadge />}
          </h1>
        </div>

        {activeTool === 'hub' && (
          <div className="text-xs text-[#929B9B] font-mono tabular-nums whitespace-nowrap">
            {db.resumeProfiles.length} resume(s) · {db.jobDocuments.length} saved doc(s) ·{' '}
            {db.applicationChecklist.filter((i) => i.completed).length}/
            {db.applicationChecklist.length} checklist
          </div>
        )}
      </div>

      {/* Sub-mode switcher for merged tools */}
      {(activeTool === 'photo-resize' ||
        activeTool === 'photo-compress' ||
        activeTool === 'photo-enhance') && (
        <div className="grid grid-cols-3 sm:inline-flex items-center p-1 rounded-xl bg-[#121719] border border-white/[0.08] gap-1 w-full sm:w-auto">
          {(
            [
              { id: 'photo-resize', label: 'All-in-One' },
              { id: 'photo-compress', label: 'KB Compress' },
              { id: 'photo-enhance', label: 'Enhance' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTool(tab.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                activeTool === tab.id
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {(activeTool === 'image-to-pdf' || activeTool === 'image-a4') && (
        <div className="grid grid-cols-2 sm:inline-flex items-center p-1 rounded-xl bg-[#121719] border border-white/[0.08] gap-1 w-full sm:w-auto">
          {(
            [
              { id: 'image-to-pdf', label: 'Multi-Page PDF' },
              { id: 'image-a4', label: 'Single A4 Sheet' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTool(tab.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                activeTool === tab.id
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {(activeTool === 'job-docs' || activeTool === 'checklist') && (
        <div className="grid grid-cols-2 sm:inline-flex items-center p-1 rounded-xl bg-[#121719] border border-white/[0.08] gap-1 w-full sm:w-auto">
          {(
            [
              { id: 'job-docs', label: 'Saved Docs' },
              { id: 'checklist', label: 'Checklist' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTool(tab.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                activeTool === tab.id
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Hub Grid of 7 Clean Tool Cards */}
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
                    <div className="flex items-center gap-2">
                      {tool.isPro && <ProBadge />}
                      <span className="text-xs font-mono tabular-nums text-[#929B9B]">
                        {tool.number}
                      </span>
                    </div>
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
