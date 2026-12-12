import React, { useEffect, useMemo, useState } from 'react';
import { type MissionSummary, type VoiceOption } from '../../types/office';
import { MediaStudioTab, type TimelineScene } from '../../departments/media_studio/MediaStudioTab';
import { DevPreviewTab } from '../../departments/dev_studio/DevPreviewTab';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  liveMissionId: string;
  liveArtifacts: Record<string, string>;
  tasksCompleted: number;
  voices: VoiceOption[];
  isGeneratingImages: boolean;
  isGeneratingVoice: boolean;
  isRenderingVideo: boolean;
  isSyncingCapCut: boolean;
  imagesRefreshTick: number;
  onGenerateImages: (missionId: string) => void;
  onGenerateVoice: (missionId: string, ttsVoice?: string) => void;
  onRenderVideo: (missionId: string) => void;
  onSyncToCapCut: (missionId: string) => void;
  onUpdateCapCut: (missionId: string, instruction: string) => void;
  onApproveCapCutFinal: (missionId: string) => void;
  onPatchArtifact: (
    missionId: string,
    agentId: string,
    instruction: string,
    targetScene?: number
  ) => void;
}

type DrawerTab = 'plan' | 'brief' | 'video' | 'qa' | 'web';

interface ParsedPlan {
  pipeline: string[];
  research_focus: string;
  video_angle: string;
  hook_strategy: string;
  target_platform: string;
}

const STEP_LABELS: Record<string, string> = {
  rnd_research: '🔍 Chiến lược R&D',
  media_storyboard: '🎬 Kịch bản & Style',
  voice_production: '🎙️ Thu âm Edge-TTS',
  visual_production: '🎨 Họa sĩ AI',
  video_assembly: '🎞️ FFmpeg MP4 & SRT',
  capcut_sync: '🎛️ Đồng bộ CapCut PC',
  qa_publish: '✅ QA & SEO Đăng bài',
};

function formatSrtTc(totalMs: number): string {
  const clamped = Math.max(0, Math.round(totalMs));
  const hours = Math.floor(clamped / 3_600_000);
  const minutes = Math.floor((clamped % 3_600_000) / 60_000);
  const seconds = Math.floor((clamped % 60_000) / 1000);
  const millis = clamped % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} style={{ color: '#0f172a', fontWeight: 700 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} style={{ color: '#334155', fontStyle: 'italic' }}>
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          style={{
            background: '#eff6ff',
            color: '#1d4ed8',
            padding: '1px 5px',
            borderRadius: '4px',
            fontFamily: 'monospace',
            fontSize: '12px',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const MarkdownView: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: Array<{ text: string; ordered: boolean }> = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? 'ol' : 'ul';
    blocks.push(
      <Tag
        key={`${keyPrefix}-list`}
        style={{
          paddingLeft: '20px',
          margin: '6px 0 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          color: '#334155',
          fontSize: '13.5px',
          lineHeight: 1.6,
        }}
      >
        {listItems.map((item, i) => (
          <li key={i}>{renderInlineMarkdown(item.text)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${idx}`);
      return;
    }

    if (line === '---' || line === '***') {
      flushList(`hr-${idx}`);
      blocks.push(<hr key={`hr-${idx}`} style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '12px 0' }} />);
      return;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      flushList(`h-${idx}`);
      const level = headingMatch[1].length;
      const sizes = ['19px', '16.5px', '15px', '14px'];
      const colors = ['#1d4ed8', '#0f172a', '#7c3aed', '#0891b2'];
      blocks.push(
        <div
          key={`h-${idx}`}
          style={{
            fontSize: sizes[level - 1],
            color: colors[level - 1],
            fontWeight: 800,
            margin: '14px 0 6px',
          }}
        >
          {renderInlineMarkdown(headingMatch[2])}
        </div>
      );
      return;
    }

    const bulletMatch = line.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList(`switch-${idx}`);
      listItems.push({ text: bulletMatch[1], ordered: false });
      return;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList(`switch-${idx}`);
      listItems.push({ text: orderedMatch[1], ordered: true });
      return;
    }

    flushList(`p-${idx}`);
    blocks.push(
      <p key={`p-${idx}`} style={{ fontSize: '13.5px', lineHeight: 1.65, color: '#334155', margin: '6px 0' }}>
        {renderInlineMarkdown(line)}
      </p>
    );
  });

  flushList('end');
  return <div>{blocks}</div>;
};

export const ArtifactsDrawer: React.FC<Props> = ({
  isOpen,
  onClose,
  liveMissionId,
  liveArtifacts,
  tasksCompleted,
  voices,
  isGeneratingImages,
  isGeneratingVoice,
  isRenderingVideo,
  isSyncingCapCut,
  imagesRefreshTick,
  onGenerateImages,
  onGenerateVoice,
  onRenderVideo,
  onSyncToCapCut,
  onUpdateCapCut,
  onApproveCapCutFinal,
  onPatchArtifact,
}) => {
  const [missions, setMissions] = useState<MissionSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [artifacts, setArtifacts] = useState<Record<string, string>>({});
  const [missionFiles, setMissionFiles] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<DrawerTab>('video');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [patchingState, setPatchingState] = useState<{ scene: number; tick: number } | null>(null);
  const patchingScene = patchingState && patchingState.tick === imagesRefreshTick ? patchingState.scene : null;

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetch('http://localhost:8000/api/missions')
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const list: MissionSummary[] = Array.isArray(data?.missions) ? data.missions : [];
        setMissions(list);
        if (liveMissionId && list.some((m) => m.mission_id === liveMissionId)) {
          setSelectedId(liveMissionId);
        } else if (list.length > 0) {
          setSelectedId((prev) => (prev && list.some((m) => m.mission_id === prev) ? prev : list[0].mission_id));
        }
      })
      .catch(() => { /* ignore fetch errors */ });
    return () => {
      cancelled = true;
    };
  }, [isOpen, liveMissionId, tasksCompleted, imagesRefreshTick]);

  useEffect(() => {
    if (!isOpen || !selectedId) return;
    let cancelled = false;
    fetch(`http://localhost:8000/api/missions/${encodeURIComponent(selectedId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.artifacts) {
          setArtifacts(data.artifacts);
        } else if (selectedId === liveMissionId) {
          setArtifacts(liveArtifacts);
        }
        if (Array.isArray(data?.files)) {
          setMissionFiles(data.files);
        } else if (Array.isArray(data?.mission?.files)) {
          setMissionFiles(data.mission.files);
        }
      })
      .catch(() => { /* ignore fetch errors */ });
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedId, liveMissionId, liveArtifacts, imagesRefreshTick]);

  const parsedPlan: ParsedPlan | null = useMemo(() => {
    const raw = artifacts['project_plan.json'];
    if (!raw) return null;
    try {
      const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const d = JSON.parse(cleaned) as Record<string, unknown>;
      return {
        pipeline: Array.isArray(d.pipeline) ? d.pipeline.map(String) : [],
        research_focus: String(d.research_focus || ''),
        video_angle: String(d.video_angle || ''),
        hook_strategy: String(d.hook_strategy || ''),
        target_platform: String(d.target_platform || ''),
      };
    } catch {
      return null;
    }
  }, [artifacts]);

  const timelineScenes: TimelineScene[] = useMemo(() => {
    const manifestRaw = artifacts['capcut_package_manifest.json'];
    if (manifestRaw) {
      try {
        const m = JSON.parse(manifestRaw) as { timeline_tracks?: Array<Record<string, unknown>> };
        if (Array.isArray(m.timeline_tracks)) {
          return m.timeline_tracks.map((t, idx: number) => ({
            scene_number: Number(t.scene_number ?? idx + 1),
            duration_sec: Number(t.duration_sec ?? 5),
            start_srt: String(t.start_srt || ''),
            end_srt: String(t.end_srt || ''),
            visual_prompt: String(t.visual_prompt || ''),
            voiceover_vi: String(t.voiceover_vi || ''),
            image_file: t.image_file ? String(t.image_file) : undefined,
            voice_file: t.voice_file ? String(t.voice_file) : undefined,
          }));
        }
      } catch {
        /* fallback to storyboard.json */
      }
    }

    const sbRaw = artifacts['storyboard.json'];
    if (!sbRaw) return [];
    try {
      const cleaned = sbRaw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned) as { scenes?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.scenes) ? parsed.scenes : [];
      let cursorMs = 0;
      return list.map((s, idx: number) => {
        const dur = Math.max(0.5, Number(s.duration_sec ?? 5));
        const durMs = Math.round(dur * 1000);
        const startTc = formatSrtTc(cursorMs);
        cursorMs += durMs;
        const endTc = formatSrtTc(cursorMs);
        return {
          scene_number: Number(s.scene_number ?? idx + 1),
          duration_sec: dur,
          start_srt: startTc,
          end_srt: endTc,
          visual_prompt: String(s.visual_prompt || ''),
          voiceover_vi: String(s.voiceover_vi || ''),
          voice_file: s.voice_file ? String(s.voice_file) : undefined,
        };
      });
    } catch {
      return [];
    }
  }, [artifacts]);

  if (!isOpen) return null;

  const selectedMission = missions.find((m) => m.mission_id === selectedId);
  const effectiveFiles = missionFiles.length > 0 ? missionFiles : selectedMission?.files || [];
  const marketBrief = artifacts['market_brief.md'] || '';
  const publishPackage = artifacts['publish_package.md'] || '';
  const subtitlesSrt = artifacts['subtitles.srt'] || '';
  const manifestJson = artifacts['capcut_package_manifest.json'] || '';
  const indexHtml = artifacts['index.html'] || '';
  const hasCleanImages = timelineScenes.some(
    (s) => Boolean(s.image_file) || effectiveFiles.includes(`scene_${s.scene_number}_clean.png`)
  );

  const handleCopyPrompt = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
  };

  const tabs: Array<{ id: DrawerTab; label: string; hasData: boolean }> = [
    { id: 'video', label: '🎬 Xưởng Video (MP4 & CapCut)', hasData: timelineScenes.length > 0 },
    { id: 'qa', label: '✅ QA & SEO Đăng bài', hasData: Boolean(publishPackage) },
    { id: 'brief', label: '📊 Chiến lược R&D', hasData: Boolean(marketBrief) },
    { id: 'plan', label: '📋 Kế hoạch điều phối', hasData: Boolean(parsedPlan) },
  ];
  if (indexHtml) {
    tabs.push({ id: 'web', label: '🌐 Web (Dự án cũ)', hasData: true });
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: '20px',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(1240px, 95vw)',
          height: '86vh',
          background: '#ffffff',
          border: '1px solid #cbd5e1',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 28px 70px rgba(15, 23, 42, 0.25)',
        }}
      >
        <div
          style={{
            padding: '12px 18px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
              🎬 Kết quả Sản xuất Video & Kho lưu trữ
            </span>
            {selectedMission && (
              <span
                style={{
                  fontSize: '11px',
                  color: '#475569',
                  background: '#e2e8f0',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  fontWeight: 600,
                }}
              >
                {selectedMission.mission_id}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              color: '#334155',
              borderRadius: '8px',
              padding: '5px 12px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            ✕ Đóng
          </button>
        </div>

        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Left Panel: Saved Missions */}
          <aside
            style={{
              width: '286px',
              borderRight: '1px solid #e2e8f0',
              background: '#f8fafc',
              padding: '12px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', letterSpacing: '0.4px' }}>
              LỊCH SỬ VIDEO ({missions.length})
            </div>

            {missions.length === 0 ? (
              <div style={{ fontSize: '12px', color: '#64748b', padding: '10px 0', lineHeight: 1.5 }}>
                Chưa có video nào được lưu. Hãy nhập chủ đề ở thanh dưới để bắt đầu sản xuất!
              </div>
            ) : (
              missions.map((m) => {
                const isSelected = m.mission_id === selectedId;
                const statusColor =
                  m.status === 'COMPLETED'
                    ? '#16a34a'
                    : m.status === 'WAITING_APPROVAL'
                      ? '#d97706'
                      : '#2563eb';
                return (
                  <div
                    key={m.mission_id}
                    onClick={() => setSelectedId(m.mission_id)}
                    style={{
                      background: isSelected ? '#eff6ff' : '#ffffff',
                      border: isSelected ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '10px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '5px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: '#0f172a',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {m.prompt || m.mission_id}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px' }}>
                      <span style={{ color: statusColor, fontWeight: 700 }}>
                        {m.status}
                        {m.qa_score ? ` • QA ${m.qa_score}%` : ''}
                      </span>
                      <span style={{ color: '#64748b' }}>
                        {m.created_at ? new Date(m.created_at).toLocaleString('vi-VN') : ''}
                      </span>
                    </div>
                    <div style={{ fontSize: '10px', color: '#64748b' }}>
                      {m.total_tokens.toLocaleString()} tok • ${m.cost_usd} • {m.files?.length || 0} file
                    </div>
                  </div>
                );
              })
            )}
          </aside>

          {/* Right Panel */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#ffffff' }}>
            <div
              style={{
                display: 'flex',
                gap: '6px',
                padding: '10px 16px',
                borderBottom: '1px solid #e2e8f0',
                background: '#f8fafc',
                flexWrap: 'wrap',
              }}
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      background: active ? '#ffffff' : 'transparent',
                      border: active ? '1px solid #2563eb' : '1px solid transparent',
                      color: active ? '#1d4ed8' : tab.hasData ? '#334155' : '#94a3b8',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: active ? '0 1px 4px rgba(15, 23, 42, 0.06)' : 'none',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px' }}>
              {!selectedId ? (
                <div style={{ fontSize: '13px', color: '#64748b' }}>Chọn một dự án ở cột trái để xem kết quả.</div>
              ) : activeTab === 'plan' ? (
                parsedPlan ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div
                      style={{
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '12px',
                        padding: '14px',
                      }}
                    >
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', marginBottom: '8px' }}>
                        LUỒNG SẢN XUẤT VIDEO (HARNESS PIPELINE)
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            background: '#eff6ff',
                            border: '1px solid #2563eb',
                            color: '#1d4ed8',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 700,
                          }}
                        >
                          💠 Điều phối AI
                        </span>
                        {parsedPlan.pipeline.map((step) => (
                          <React.Fragment key={step}>
                            <span style={{ color: '#94a3b8' }}>➔</span>
                            <span
                              style={{
                                background: '#f0f9ff',
                                border: '1px solid #0284c7',
                                color: '#0369a1',
                                padding: '4px 10px',
                                borderRadius: '6px',
                                fontSize: '12px',
                                fontWeight: 700,
                              }}
                            >
                              {STEP_LABELS[step] || step}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                        gap: '12px',
                      }}
                    >
                      {[
                        { title: '🔍 Mục tiêu Chiến lược (R&D)', value: parsedPlan.research_focus, accent: '#2563eb' },
                        { title: '🎬 Góc độ Video', value: parsedPlan.video_angle, accent: '#7c3aed' },
                        { title: '⚡ Hook 3s đầu', value: parsedPlan.hook_strategy, accent: '#d97706' },
                        { title: '📱 Nền tảng mục tiêu', value: parsedPlan.target_platform, accent: '#059669' },
                      ].map((card) => (
                        <div
                          key={card.title}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderTop: `3px solid ${card.value ? card.accent : '#cbd5e1'}`,
                            borderRadius: '10px',
                            padding: '14px',
                          }}
                        >
                          <div style={{ fontSize: '12px', fontWeight: 800, color: card.accent, marginBottom: '8px' }}>
                            {card.title}
                          </div>
                          <div style={{ fontSize: '13px', lineHeight: 1.55, color: card.value ? '#334155' : '#94a3b8' }}>
                            {card.value || 'Không áp dụng.'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: '13px', color: '#64748b' }}>Chưa có dữ liệu kế hoạch cho dự án này.</div>
                )
              ) : activeTab === 'brief' ? (
                marketBrief ? (
                  <div
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '18px 22px',
                    }}
                  >
                    <MarkdownView content={marketBrief} />
                  </div>
                ) : (
                  <div style={{ fontSize: '13px', color: '#64748b' }}>
                    Dự án này không có báo cáo chiến lược R&D.
                  </div>
                )
              ) : activeTab === 'qa' ? (
                publishPackage ? (
                  <div
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '18px 22px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
                      <button
                        onClick={() => downloadTextFile('publish_package.md', publishPackage)}
                        style={{
                          background: '#eff6ff',
                          border: '1px solid #2563eb',
                          color: '#1d4ed8',
                          padding: '5px 10px',
                          borderRadius: '6px',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        ⬇ Tải publish_package.md
                      </button>
                    </div>
                    <MarkdownView content={publishPackage} />
                  </div>
                ) : (
                  <div style={{ fontSize: '13px', color: '#64748b' }}>
                    Chưa có hồ sơ kiểm duyệt QA & SEO cho video này.
                  </div>
                )
              ) : activeTab === 'video' ? (
                <MediaStudioTab
                  selectedId={selectedId}
                  timelineScenes={timelineScenes}
                  missionFiles={effectiveFiles}
                  subtitlesSrt={subtitlesSrt}
                  manifestJson={manifestJson}
                  capcutStatusJson={artifacts['capcut_pc_status.json'] || ''}
                  capcutSpecJson={artifacts['capcut_edit_spec.json'] || ''}
                  voices={voices}
                  hasCleanImages={hasCleanImages}
                  isGeneratingImages={isGeneratingImages}
                  isGeneratingVoice={isGeneratingVoice}
                  isRenderingVideo={isRenderingVideo}
                  isSyncingCapCut={isSyncingCapCut}
                  imagesRefreshTick={imagesRefreshTick}
                  patchingScene={patchingScene}
                  copiedKey={copiedKey}
                  onGenerateImages={onGenerateImages}
                  onGenerateVoice={onGenerateVoice}
                  onRenderVideo={onRenderVideo}
                  onSyncToCapCut={onSyncToCapCut}
                  onUpdateCapCut={onUpdateCapCut}
                  onApproveCapCutFinal={onApproveCapCutFinal}
                  onPatchScene={(sceneNumber) => {
                    setPatchingState({ scene: sceneNumber, tick: imagesRefreshTick });
                    onPatchArtifact(
                      selectedId,
                      'visual_artist',
                      sceneNumber > 1
                        ? 'Keep consistent visual style and characters with Scene 1'
                        : 'Generate clean high-quality scene image',
                      sceneNumber
                    );
                  }}
                  onCopyPrompt={handleCopyPrompt}
                  onDownloadText={downloadTextFile}
                />
              ) : (
                <DevPreviewTab indexHtml={indexHtml} onDownloadHtml={downloadTextFile} />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
