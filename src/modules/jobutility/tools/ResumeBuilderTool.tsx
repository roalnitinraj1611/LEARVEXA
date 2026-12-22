import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Download,
  Printer,
  Share2,
  FolderPlus,
  CheckCircle2,
  Copy,
} from 'lucide-react';
import {
  JobDocumentCategory,
  JobDocumentRecord,
  ResumeEducationEntry,
  ResumeProfile,
  ResumeTemplateId,
  ResumeWorkEntry,
} from '../../../core/types';
import {
  buildResumeA4Pdf,
  shareOrPrintPdfBytes,
  triggerDownloadBytes,
} from '../../../core/jobUtilityEngine';
import { saveJobDocBlob } from '../../../core/storage';

interface ResumeBuilderToolProps {
  profiles: ResumeProfile[];
  onSaveProfile: (profile: ResumeProfile) => void;
  onDeleteProfile: (id: string) => void;
  onSaveToJobDocs: (doc: JobDocumentRecord) => void;
}

const TEMPLATES: Array<{ id: ResumeTemplateId; label: string; note: string }> = [
  { id: 'professional_simple', label: 'Professional Simple', note: 'Clean single-column layout' },
  { id: 'modern_professional', label: 'Modern Professional', note: 'Emerald accent rule & crisp spacing' },
  { id: 'government_job', label: 'Government Job Resume', note: 'Formal uppercase section headings & declaration' },
  { id: 'fresher', label: 'Fresher Resume', note: 'Prioritizes education, skills & certifications' },
  { id: 'experienced', label: 'Experienced Candidate Resume', note: 'Leads with work experience before academics' },
];

function createBlankResume(count: number): ResumeProfile {
  return {
    id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    profileTitle: `Resume Profile ${count + 1}`,
    templateId: 'government_job',
    fullName: '',
    mobile: '',
    email: '',
    address: '',
    careerObjective: '',
    education: [
      { id: `edu_10_${Date.now()}`, level: '10th (Matriculation)', boardOrUniversity: '', passingYear: '', percentageOrCgpa: '', gradeOrDivision: '' },
      { id: `edu_12_${Date.now() + 1}`, level: '12th (Intermediate)', boardOrUniversity: '', passingYear: '', percentageOrCgpa: '', gradeOrDivision: '' },
      { id: `edu_grad_${Date.now() + 2}`, level: 'Graduation', boardOrUniversity: '', passingYear: '', percentageOrCgpa: '', gradeOrDivision: '' },
    ],
    computerSkills: [],
    certifications: [],
    workExperience: [],
    languages: [],
    achievements: [],
    declarationText: '',
    signatureName: '',
    place: '',
    date: '',
    updatedAt: new Date().toISOString(),
  };
}

export const ResumeBuilderTool: React.FC<ResumeBuilderToolProps> = ({
  profiles,
  onSaveProfile,
  onDeleteProfile,
  onSaveToJobDocs,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(profiles[0]?.id ?? null);
  const [draft, setDraft] = useState<ResumeProfile>(() =>
    profiles[0] ? { ...profiles[0] } : createBlankResume(profiles.length)
  );
  const [skillsText, setSkillsText] = useState(() => (profiles[0]?.computerSkills || []).join(', '));
  const [certsText, setCertsText] = useState(() => (profiles[0]?.certifications || []).join('\n'));
  const [langsText, setLangsText] = useState(() => (profiles[0]?.languages || []).join(', '));
  const [achievementsText, setAchievementsText] = useState(() => (profiles[0]?.achievements || []).join('\n'));
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadIntoDraft = (p: ResumeProfile) => {
    setSelectedId(p.id);
    setDraft({ ...p });
    setSkillsText(p.computerSkills.join(', '));
    setCertsText(p.certifications.join('\n'));
    setLangsText(p.languages.join(', '));
    setAchievementsText(p.achievements.join('\n'));
    setStatusMsg('');
    setErrorMsg('');
  };

  const materializedDraft = useMemo<ResumeProfile>(() => {
    return {
      ...draft,
      computerSkills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
      certifications: certsText.split('\n').map((s) => s.trim()).filter(Boolean),
      languages: langsText.split(',').map((s) => s.trim()).filter(Boolean),
      achievements: achievementsText.split('\n').map((s) => s.trim()).filter(Boolean),
      updatedAt: new Date().toISOString(),
    };
  }, [draft, skillsText, certsText, langsText, achievementsText]);

  const handleSave = () => {
    setErrorMsg('');
    onSaveProfile(materializedDraft);
    setSelectedId(materializedDraft.id);
    setStatusMsg('Resume profile saved locally.');
  };

  const handleNewProfile = () => {
    const fresh = createBlankResume(profiles.length);
    loadIntoDraft(fresh);
    setStatusMsg('Blank profile initialized — only fields you enter are exported.');
  };

  const handleExportPdf = async (action: 'download' | 'print' | 'share' | 'save_vault') => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const pdfBytes = await buildResumeA4Pdf(materializedDraft);
      const baseName = (materializedDraft.fullName || materializedDraft.profileTitle || 'Resume')
        .replace(/[^a-zA-Z0-9_-]+/g, '_');

      if (action === 'download') {
        triggerDownloadBytes(pdfBytes, `${baseName}_A4_Resume.pdf`, 'application/pdf');
        setStatusMsg('Exported A4 PDF locally.');
      } else if (action === 'print') {
        const msg = await shareOrPrintPdfBytes(pdfBytes, baseName, 'print');
        setStatusMsg(msg);
      } else if (action === 'share') {
        const msg = await shareOrPrintPdfBytes(pdfBytes, baseName, 'share');
        setStatusMsg(msg);
      } else {
        const docId = `jdoc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await saveJobDocBlob(docId, pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer);
        const nowIso = new Date().toISOString();
        onSaveToJobDocs({
          id: docId,
          title: `${materializedDraft.profileTitle || 'Resume'} (A4 PDF)`,
          fileName: `${baseName}_A4_Resume.pdf`,
          mimeType: 'application/pdf',
          fileSizeBytes: pdfBytes.byteLength,
          category: 'Resume' as JobDocumentCategory,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        setStatusMsg('Saved A4 Resume PDF into Job Documents Manager.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate A4 PDF.');
    } finally {
      setBusy(false);
    }
  };

  const addEducationRow = () => {
    const row: ResumeEducationEntry = {
      id: `edu_${Date.now()}`,
      level: '',
      boardOrUniversity: '',
      passingYear: '',
      percentageOrCgpa: '',
      gradeOrDivision: '',
    };
    setDraft((prev) => ({ ...prev, education: [...prev.education, row] }));
  };

  const addWorkRow = () => {
    const row: ResumeWorkEntry = {
      id: `wrk_${Date.now()}`,
      role: '',
      organization: '',
      duration: '',
      summary: '',
    };
    setDraft((prev) => ({ ...prev, workExperience: [...prev.workExperience, row] }));
  };

  return (
    <div className="space-y-6">
      {/* Profile Selector & Actions */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => loadIntoDraft(p)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border whitespace-nowrap ${
                selectedId === p.id
                  ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                  : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              {p.profileTitle || 'Untitled Profile'}
            </button>
          ))}
          <button
            type="button"
            onClick={handleNewProfile}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#438BFF] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Blank Resume
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold whitespace-nowrap"
          >
            Save Profile
          </button>
          {selectedId && profiles.some((p) => p.id === selectedId) && (
            <>
              <button
                type="button"
                onClick={() => {
                  const clone: ResumeProfile = {
                    ...materializedDraft,
                    id: `res_${Date.now()}`,
                    profileTitle: `${materializedDraft.profileTitle} Copy`,
                  };
                  loadIntoDraft(clone);
                }}
                className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#F5F7F7] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                Duplicate
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteProfile(selectedId);
                  handleNewProfile();
                }}
                className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-red-500/30 text-xs text-red-400 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/30 px-4 py-2.5 text-xs text-[#00D68F] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-xs text-red-400">
          {errorMsg}
        </div>
      )}

      {/* Split Editor + Live A4 Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Editor */}
        <div className="xl:col-span-6 space-y-5 rounded-2xl bg-[#121719] border border-white/[0.08] p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#929B9B] mb-1">Profile Label</label>
              <input
                type="text"
                value={draft.profileTitle}
                onChange={(e) => setDraft({ ...draft, profileTitle: e.target.value })}
                placeholder="e.g., SSC CGL Resume"
                className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#929B9B] mb-1">Resume Template</label>
              <select
                value={draft.templateId}
                onChange={(e) =>
                  setDraft({ ...draft, templateId: e.target.value as ResumeTemplateId })
                }
                className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7]"
              >
                {TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <h3 className="text-sm font-semibold text-[#F5F7F7]">Personal Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={draft.fullName}
                onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                placeholder="Full Name"
                className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7]"
              />
              <input
                type="tel"
                value={draft.mobile}
                onChange={(e) => setDraft({ ...draft, mobile: e.target.value })}
                placeholder="Mobile Number"
                className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7]"
              />
              <input
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                placeholder="Email Address"
                className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7]"
              />
              <input
                type="text"
                value={draft.address}
                onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                placeholder="Full Correspondence Address"
                className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7]"
              />
            </div>
            <textarea
              rows={2}
              value={draft.careerObjective}
              onChange={(e) => setDraft({ ...draft, careerObjective: e.target.value })}
              placeholder="Career Objective (leave blank if omitted)"
              className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 text-sm text-[#F5F7F7]"
            />
          </div>

          {/* Education */}
          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F5F7F7]">Educational Qualifications</h3>
              <button
                type="button"
                onClick={addEducationRow}
                className="text-xs font-medium text-[#00D68F] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Qualification
              </button>
            </div>
            {draft.education.map((edu, idx) => (
              <div key={edu.id} className="p-3 rounded-xl bg-[#0D1012] border border-white/[0.06] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={edu.level}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, level: e.target.value };
                      setDraft({ ...draft, education: next });
                    }}
                    placeholder="Level (e.g., 10th, 12th, Graduation)"
                    className="flex-1 min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.08] px-2.5 text-xs text-[#F5F7F7]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        education: draft.education.filter((x) => x.id !== edu.id),
                      })
                    }
                    className="p-1.5 text-[#929B9B] hover:text-red-400"
                    aria-label="Remove qualification"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={edu.boardOrUniversity}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, boardOrUniversity: e.target.value };
                      setDraft({ ...draft, education: next });
                    }}
                    placeholder="Board / University"
                    className="min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.08] px-2.5 text-xs text-[#F5F7F7]"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={edu.passingYear}
                      onChange={(e) => {
                        const next = [...draft.education];
                        next[idx] = { ...edu, passingYear: e.target.value };
                        setDraft({ ...draft, education: next });
                      }}
                      placeholder="Year"
                      className="min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.08] px-2 text-xs text-[#F5F7F7]"
                    />
                    <input
                      type="text"
                      value={edu.percentageOrCgpa}
                      onChange={(e) => {
                        const next = [...draft.education];
                        next[idx] = { ...edu, percentageOrCgpa: e.target.value };
                        setDraft({ ...draft, education: next });
                      }}
                      placeholder="% / CGPA"
                      className="min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.08] px-2 text-xs text-[#F5F7F7]"
                    />
                    <input
                      type="text"
                      value={edu.gradeOrDivision}
                      onChange={(e) => {
                        const next = [...draft.education];
                        next[idx] = { ...edu, gradeOrDivision: e.target.value };
                        setDraft({ ...draft, education: next });
                      }}
                      placeholder="Grade"
                      className="min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.08] px-2 text-xs text-[#F5F7F7]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Work Experience */}
          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F5F7F7]">Work Experience</h3>
              <button
                type="button"
                onClick={addWorkRow}
                className="text-xs font-medium text-[#00D68F] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Experience
              </button>
            </div>
            {draft.workExperience.map((wrk, idx) => (
              <div key={wrk.id} className="p-3 rounded-xl bg-[#0D1012] border border-white/[0.06] space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={wrk.role}
                    onChange={(e) => {
                      const next = [...draft.workExperience];
                      next[idx] = { ...wrk, role: e.target.value };
                      setDraft({ ...draft, workExperience: next });
                    }}
                    placeholder="Role / Post"
                    className="min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.08] px-2.5 text-xs text-[#F5F7F7]"
                  />
                  <input
                    type="text"
                    value={wrk.organization}
                    onChange={(e) => {
                      const next = [...draft.workExperience];
                      next[idx] = { ...wrk, organization: e.target.value };
                      setDraft({ ...draft, workExperience: next });
                    }}
                    placeholder="Department / Employer"
                    className="min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.08] px-2.5 text-xs text-[#F5F7F7]"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={wrk.duration}
                      onChange={(e) => {
                        const next = [...draft.workExperience];
                        next[idx] = { ...wrk, duration: e.target.value };
                        setDraft({ ...draft, workExperience: next });
                      }}
                      placeholder="Duration"
                      className="flex-1 min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.08] px-2.5 text-xs text-[#F5F7F7]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          workExperience: draft.workExperience.filter((x) => x.id !== wrk.id),
                        })
                      }
                      className="p-1.5 text-[#929B9B] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={wrk.summary}
                  onChange={(e) => {
                    const next = [...draft.workExperience];
                    next[idx] = { ...wrk, summary: e.target.value };
                    setDraft({ ...draft, workExperience: next });
                  }}
                  placeholder="Key responsibilities"
                  className="w-full rounded-lg bg-[#121719] border border-white/[0.08] p-2 text-xs text-[#F5F7F7]"
                />
              </div>
            ))}
          </div>

          {/* Skills, Certifications, Languages, Achievements */}
          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <h3 className="text-sm font-semibold text-[#F5F7F7]">Skills, Certifications &amp; Languages</h3>
            <input
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="Computer Skills (comma-separated, e.g. MS Office, Typing 35 WPM, Tally)"
              className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
            />
            <textarea
              rows={2}
              value={certsText}
              onChange={(e) => setCertsText(e.target.value)}
              placeholder="Certifications (one per line, e.g. CCC, O-Level)"
              className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 text-xs text-[#F5F7F7]"
            />
            <input
              type="text"
              value={langsText}
              onChange={(e) => setLangsText(e.target.value)}
              placeholder="Languages Known (comma-separated)"
              className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
            />
            <textarea
              rows={2}
              value={achievementsText}
              onChange={(e) => setAchievementsText(e.target.value)}
              placeholder="Achievements (one per line)"
              className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 text-xs text-[#F5F7F7]"
            />
          </div>

          {/* Declaration & Signature */}
          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <h3 className="text-sm font-semibold text-[#F5F7F7]">Declaration &amp; Signature</h3>
            <textarea
              rows={2}
              value={draft.declarationText}
              onChange={(e) => setDraft({ ...draft, declarationText: e.target.value })}
              placeholder="e.g., I hereby declare that all statements made above are true and correct to the best of my knowledge."
              className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 text-xs text-[#F5F7F7]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={draft.place}
                onChange={(e) => setDraft({ ...draft, place: e.target.value })}
                placeholder="Place"
                className="min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
              />
              <input
                type="text"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                placeholder="Date"
                className="min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
              />
              <input
                type="text"
                value={draft.signatureName}
                onChange={(e) => setDraft({ ...draft, signatureName: e.target.value })}
                placeholder="Signature Name"
                className="min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
              />
            </div>
          </div>
        </div>

        {/* Live A4 Preview + Export Actions */}
        <div className="xl:col-span-6 space-y-4">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#929B9B]">
              A4 Print Preview · {TEMPLATES.find((t) => t.id === draft.templateId)?.label}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExportPdf('download')}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" /> Export A4 PDF
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExportPdf('save_vault')}
                className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#438BFF] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" /> Save to Docs
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExportPdf('print')}
                className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExportPdf('share')}
                className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" /> Share
              </button>
            </div>
          </div>

          {/* Crisp A4 White Paper Simulation */}
          <div className="rounded-2xl bg-white text-slate-900 p-7 sm:p-9 shadow-xl min-h-[680px] space-y-4 text-xs leading-relaxed">
            <div
              className={`pb-3 border-b-2 ${
                draft.templateId === 'modern_professional'
                  ? 'border-emerald-700'
                  : draft.templateId === 'government_job'
                  ? 'border-blue-900'
                  : 'border-slate-800'
              }`}
            >
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                {materializedDraft.fullName || 'Your Name (Blank until entered)'}
              </h2>
              <p className="mt-1 text-[11px] text-slate-600">
                {[materializedDraft.mobile, materializedDraft.email, materializedDraft.address]
                  .filter(Boolean)
                  .join('  |  ') || 'Contact details will appear here as entered'}
              </p>
            </div>

            {materializedDraft.careerObjective && (
              <div>
                <h3 className="font-bold text-slate-800 border-b border-slate-300 pb-0.5 mb-1.5">
                  {draft.templateId === 'government_job' ? 'CAREER OBJECTIVE' : 'Career Objective'}
                </h3>
                <p className="text-slate-700">{materializedDraft.careerObjective}</p>
              </div>
            )}

            {materializedDraft.education.some(
              (e) => e.level || e.boardOrUniversity || e.passingYear || e.percentageOrCgpa
            ) && (
              <div>
                <h3 className="font-bold text-slate-800 border-b border-slate-300 pb-0.5 mb-1.5">
                  {draft.templateId === 'government_job'
                    ? 'EDUCATIONAL QUALIFICATIONS'
                    : 'Educational Qualifications'}
                </h3>
                <div className="space-y-1.5">
                  {materializedDraft.education
                    .filter((e) => e.level || e.boardOrUniversity || e.passingYear || e.percentageOrCgpa)
                    .map((edu) => (
                      <div key={edu.id}>
                        <div className="font-semibold text-slate-900">
                          {[edu.level, edu.boardOrUniversity].filter(Boolean).join(' — ')}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {[
                            edu.passingYear && `Year: ${edu.passingYear}`,
                            edu.percentageOrCgpa && `Score: ${edu.percentageOrCgpa}`,
                            edu.gradeOrDivision && `Grade: ${edu.gradeOrDivision}`,
                          ]
                            .filter(Boolean)
                            .join(' | ')}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {materializedDraft.workExperience.some((w) => w.role || w.organization || w.summary) && (
              <div>
                <h3 className="font-bold text-slate-800 border-b border-slate-300 pb-0.5 mb-1.5">
                  {draft.templateId === 'government_job' ? 'WORK EXPERIENCE' : 'Work Experience'}
                </h3>
                <div className="space-y-1.5">
                  {materializedDraft.workExperience
                    .filter((w) => w.role || w.organization || w.summary)
                    .map((w) => (
                      <div key={w.id}>
                        <div className="font-semibold text-slate-900">
                          {[w.role, w.organization, w.duration].filter(Boolean).join(' · ')}
                        </div>
                        {w.summary && <p className="text-slate-700">{w.summary}</p>}
                      </div>
                    ))}
                </div>
              </div>
            )}

            {(materializedDraft.computerSkills.length > 0 ||
              materializedDraft.certifications.length > 0) && (
              <div>
                <h3 className="font-bold text-slate-800 border-b border-slate-300 pb-0.5 mb-1.5">
                  {draft.templateId === 'government_job'
                    ? 'COMPUTER SKILLS & CERTIFICATIONS'
                    : 'Computer Skills & Certifications'}
                </h3>
                {materializedDraft.computerSkills.length > 0 && (
                  <p>
                    <strong>Skills:</strong> {materializedDraft.computerSkills.join(', ')}
                  </p>
                )}
                {materializedDraft.certifications.length > 0 && (
                  <ul className="list-disc pl-4 mt-1">
                    {materializedDraft.certifications.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {materializedDraft.achievements.length > 0 && (
              <div>
                <h3 className="font-bold text-slate-800 border-b border-slate-300 pb-0.5 mb-1.5">
                  {draft.templateId === 'government_job' ? 'ACHIEVEMENTS' : 'Achievements'}
                </h3>
                <ul className="list-disc pl-4">
                  {materializedDraft.achievements.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            )}

            {materializedDraft.languages.length > 0 && (
              <div>
                <h3 className="font-bold text-slate-800 border-b border-slate-300 pb-0.5 mb-1.5">
                  {draft.templateId === 'government_job' ? 'LANGUAGES KNOWN' : 'Languages Known'}
                </h3>
                <p>{materializedDraft.languages.join(', ')}</p>
              </div>
            )}

            {(materializedDraft.declarationText || materializedDraft.signatureName) && (
              <div className="pt-2">
                <h3 className="font-bold text-slate-800 border-b border-slate-300 pb-0.5 mb-1.5">
                  {draft.templateId === 'government_job' ? 'DECLARATION' : 'Declaration'}
                </h3>
                {materializedDraft.declarationText && (
                  <p className="text-slate-700">{materializedDraft.declarationText}</p>
                )}
                <div className="mt-5 flex items-center justify-between text-[11px] text-slate-700">
                  <span>
                    {[
                      materializedDraft.place && `Place: ${materializedDraft.place}`,
                      materializedDraft.date && `Date: ${materializedDraft.date}`,
                    ]
                      .filter(Boolean)
                      .join('   ')}
                  </span>
                  {materializedDraft.signatureName && (
                    <span className="font-semibold">({materializedDraft.signatureName})</span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
