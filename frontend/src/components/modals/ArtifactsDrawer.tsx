import React, { useEffect, useMemo, useState } from 'react';
import { type MissionSummary } from '../../types/office';
import { MediaStudioTab, type TimelineScene } from '../../departments/media_studio/MediaStudioTab';
import { DevPreviewTab } from '../../departments/dev_studio/DevPreviewTab';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  liveMissionId: string;
  liveArtifacts: Record<string, string>;
  tasksCompleted: number;
  isGeneratingImages: boolean;
  imagesRefreshTick: number;
  onGenerateImages: (missionId: string) => void;
  onPatchArtifact: (
    missionId: string,
    agentId: string,
    instruction: string,
    targetScene?: number
  ) => void;
}

type DrawerTab = 'plan' | 'brief' | 'video' | 'web';

interface ParsedPlan {
  pipeline: string[];
  research_focus: string;
  video_angle: string;
  web_goal: string;
}

const STEP_LABELS: Record<string, string> = {
  rnd_research: '🔍 R&D Research',
  media_storyboard: '🎬 Studio Video & CapCut',
  dev_studio: '💻 Dev Studio',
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
        <strong key={idx} style={{ color: '#f8fafc', fontWeight: 700 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} style={{ color: '#cbd5e1', fontStyle: 'italic' }}>
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          style={{
            background: '#1e293b',
            color: '#38bdf8',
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
          color: '#cbd5e1',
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
      blocks.push(<hr key={`hr-${idx}`} style={{ border: 'none', borderTop: '1px solid #1e293b', margin: '12px 0' }} />);
      return;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      flushList(`h-${idx}`);
      const level = headingMatch[1].length;
      const sizes = ['20px', '17px', '15px', '14px'];
      const colors = ['#38bdf8', '#f8fafc', '#fbbf24', '#a78bfa'];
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
      <p key={`p-${idx}`} style={{ fontSize: '13.5px', lineHeight: 1.65, color: '#cbd5e1', margin: '6px 0' }}>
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
  isGeneratingImages,
  imagesRefreshTick,
  onGenerateImages,
  onPatchArtifact,
}) => {
  const [missions, setMissions] = useState<MissionSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [artifacts, setArtifacts] = useState<Record<string, string>>({});
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeTab, setActiveTab] = useState<DrawerTab>('plan');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [patchingScene, setPatchingScene] = useState<number | null>(null);

  useEffect(() => {
    setPatchingScene(null);
  }, [imagesRefreshTick]);

  useEffect(() => {
    if (!isOpen) return;
    setLoadingList(true);
    fetch('http://localhost:8000/api/missions')
      .then((res) => res.json())
      .then((data) => {
        const list: MissionSummary[] = Array.isArray(data?.missions) ? data.missions : [];
        setMissions(list);
        if (liveMissionId && list.some((m) => m.mission_id === liveMissionId)) {
          setSelectedId(liveMissionId);
        } else if (list.length > 0) {
          setSelectedId((prev) => (prev && list.some((m) => m.mission_id === prev) ? prev : list[0].mission_id));
        }
      })
      .catch(() => {})
      .finally(() => setLoadingList(false));
  }, [isOpen, liveMissionId, tasksCompleted, imagesRefreshTick]);

  useEffect(() => {
    if (!isOpen || !selectedId) return;
    if (selectedId === liveMissionId && Object.keys(liveArtifacts).length > 0 && imagesRefreshTick === 0) {
      setArtifacts(liveArtifacts);
      return;
    }
    setLoadingDetail(true);
    fetch(`http://localhost:8000/api/missions/${encodeURIComponent(selectedId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.artifacts) {
          setArtifacts(data.artifacts);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingDetail(false));
  }, [isOpen, selectedId, liveMissionId, liveArtifacts, imagesRefreshTick]);

  const parsedPlan: ParsedPlan | null = useMemo(() => {
    const raw = artifacts['project_plan.json'];
    if (!raw) return null;
    try {
      const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const d = JSON.parse(cleaned);
      return {
        pipeline: Array.isArray(d.pipeline) ? d.pipeline : [],
        research_focus: String(d.research_focus || ''),
        video_angle: String(d.video_angle || ''),
        web_goal: String(d.web_goal || ''),
      };
    } catch {
      return null;
    }
  }, [artifacts]);

  const timelineScenes: TimelineScene[] = useMemo(() => {
    const manifestRaw = artifacts['capcut_package_manifest.json'];
    if (manifestRaw) {
      try {
        const m = JSON.parse(manifestRaw);
        if (Array.isArray(m.timeline_tracks)) {
          return m.timeline_tracks.map((t: any, idx: number) => ({
            scene_number: Number(t.scene_number ?? idx + 1),
            duration_sec: Number(t.duration_sec ?? 5),
            start_srt: String(t.start_srt || ''),
            end_srt: String(t.end_srt || ''),
            visual_prompt: String(t.visual_prompt || ''),
            voiceover_vi: String(t.voiceover_vi || ''),
            image_file: t.image_file ? String(t.image_file) : undefined,
          }));
        }
      } catch {}
    }

    const sbRaw = artifacts['storyboard.json'];
    if (!sbRaw) return [];
    try {
      const cleaned = sbRaw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.scenes) ? parsed.scenes : [];
      let cursorMs = 0;
      return list.map((s: any, idx: number) => {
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
        };
      });
    } catch {
      return [];
    }
  }, [artifacts]);

  if (!isOpen) return null;

  const selectedMission = missions.find((m) => m.mission_id === selectedId);
  const marketBrief = artifacts['market_brief.md'] || '';
  const subtitlesSrt = artifacts['subtitles.srt'] || '';
  const manifestJson = artifacts['capcut_package_manifest.json'] || '';
  const indexHtml = artifacts['index.html'] || '';
  const hasCleanImages = timelineScenes.some(
    (s) => Boolean(s.image_file) || selectedMission?.files?.includes(`scene_${s.scene_number}_clean.png`)
  );

  const handleCopyPrompt = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(8px)',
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
          width: 'min(1220px, 95vw)',
          height: '86vh',
          background: '#0b1120',
          border: '1px solid #334155',
          borderRadius: '14px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 30px 80px rgba(0,0,0,0.85)',
        }}
      >
        {/* Top Drawer Header */}
        <div
          style={{
            padding: '12px 18px',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#090e1a',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '15px', fontWeight: 800, color: '#f8fafc' }}>
              📦 Kết quả & Kho lưu trữ Dự án
            </span>
            {selectedMission && (
              <span
                style={{
                  fontSize: '11px',
                  color: '#94a3b8',
                  background: '#1e293b',
                  padding: '2px 8px',
                  borderRadius: '6px',
                }}
              >
                {selectedMission.mission_id}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#cbd5e1',
              borderRadius: '6px',
              padding: '4px 10px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            ✕ Đóng
          </button>
        </div>

        {/* Body Split: Left Mission List + Right 4 Tabs */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Left Panel: Saved Missions */}
          <aside
            style={{
              width: '290px',
              borderRight: '1px solid #1e293b',
              background: '#080d18',
              padding: '12px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', letterSpacing: '0.5px' }}>
              LỊCH SỬ DỰ ÁN ({missions.length})
            </div>

            {loadingList && missions.length === 0 ? (
              <div style={{ fontSize: '12px', color: '#64748b', padding: '10px 0' }}>Đang tải danh sách...</div>
            ) : missions.length === 0 ? (
              <div style={{ fontSize: '12px', color: '#64748b', padding: '10px 0', lineHeight: 1.5 }}>
                Chưa có dự án nào được lưu trong kho. Hãy gửi lệnh để các Agent bắt đầu thực thi!
              </div>
            ) : (
              missions.map((m) => {
                const isSelected = m.mission_id === selectedId;
                const statusColor =
                  m.status === 'COMPLETED'
                    ? '#4ade80'
                    : m.status === 'WAITING_APPROVAL'
                      ? '#fbbf24'
                      : '#38bdf8';
                return (
                  <div
                    key={m.mission_id}
                    onClick={() => setSelectedId(m.mission_id)}
                    style={{
                      background: isSelected ? 'rgba(56, 189, 248, 0.12)' : '#0f172a',
                      border: isSelected ? '1.5px solid #38bdf8' : '1px solid #1e293b',
                      borderRadius: '8px',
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
                        color: '#f8fafc',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {m.prompt || m.mission_id}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px' }}>
                      <span style={{ color: statusColor, fontWeight: 700 }}>{m.status}</span>
                      <span style={{ color: '#64748b' }}>
                        {m.created_at ? new Date(m.created_at).toLocaleString('vi-VN') : ''}
                      </span>
                    </div>
                    <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                      {m.total_tokens.toLocaleString()} tok • ${m.cost_usd} • {m.files?.length || 0} file
                    </div>
                  </div>
                );
              })
            )}
          </aside>

          {/* Right Panel: 4 Visual Tabs */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Tab Bar */}
            <div
              style={{
                display: 'flex',
                gap: '6px',
                padding: '10px 16px',
                borderBottom: '1px solid #1e293b',
                background: '#0b1120',
              }}
            >
              {(
                [
                  { id: 'plan', label: '📋 Kế hoạch (Plan)', hasData: Boolean(parsedPlan) },
                  { id: 'brief', label: '📊 Nghiên cứu (Market Brief)', hasData: Boolean(marketBrief) },
                  { id: 'video', label: '🎬 Studio Video & CapCut', hasData: timelineScenes.length > 0 },
                  { id: 'web', label: '🌐 Live Web Preview', hasData: Boolean(indexHtml) },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      background: active ? '#1e293b' : 'transparent',
                      border: active ? '1px solid #38bdf8' : '1px solid transparent',
                      color: active ? '#38bdf8' : tab.hasData ? '#cbd5e1' : '#475569',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px' }}>
              {loadingDetail ? (
                <div style={{ fontSize: '13px', color: '#94a3b8' }}>Đang tải dữ liệu dự án...</div>
              ) : !selectedId ? (
                <div style={{ fontSize: '13px', color: '#64748b' }}>Chọn một dự án ở cột trái để xem kết quả.</div>
              ) : activeTab === 'plan' ? (
                parsedPlan ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div
                      style={{
                        background: '#111827',
                        border: '1px solid #1e293b',
                        borderRadius: '10px',
                        padding: '14px',
                      }}
                    >
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#94a3b8', marginBottom: '8px' }}>
                        LUỒNG ĐIỀU PHỐI ĐỘNG (DYNAMIC PIPELINE)
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            background: 'rgba(245, 158, 11, 0.16)',
                            border: '1px solid #f59e0b',
                            color: '#fcd34d',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 700,
                          }}
                        >
                          👑 CEO Router
                        </span>
                        {parsedPlan.pipeline.map((step) => (
                          <React.Fragment key={step}>
                            <span style={{ color: '#64748b' }}>➔</span>
                            <span
                              style={{
                                background: 'rgba(56, 189, 248, 0.14)',
                                border: '1px solid #38bdf8',
                                color: '#7dd3fc',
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
                        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                        gap: '12px',
                      }}
                    >
                      {[
                        {
                          title: '🔍 Mục tiêu Nghiên cứu (R&D)',
                          value: parsedPlan.research_focus,
                          accent: '#38bdf8',
                        },
                        {
                          title: '🎬 Góc nhìn Video (Media)',
                          value: parsedPlan.video_angle,
                          accent: '#c084fc',
                        },
                        {
                          title: '💻 Mục tiêu Web (Dev Studio)',
                          value: parsedPlan.web_goal,
                          accent: '#4ade80',
                        },
                      ].map((card) => (
                        <div
                          key={card.title}
                          style={{
                            background: '#111827',
                            border: `1px solid ${card.value ? '#334155' : '#1e293b'}`,
                            borderTop: `3px solid ${card.value ? card.accent : '#334155'}`,
                            borderRadius: '10px',
                            padding: '14px',
                          }}
                        >
                          <div style={{ fontSize: '12px', fontWeight: 800, color: card.accent, marginBottom: '8px' }}>
                            {card.title}
                          </div>
                          <div style={{ fontSize: '13px', lineHeight: 1.55, color: card.value ? '#e2e8f0' : '#64748b' }}>
                            {card.value || 'Bỏ qua trong quy trình này (Tiết kiệm token).'}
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
                      background: '#111827',
                      border: '1px solid #1e293b',
                      borderRadius: '10px',
                      padding: '18px 22px',
                    }}
                  >
                    <MarkdownView content={marketBrief} />
                  </div>
                ) : (
                  <div style={{ fontSize: '13px', color: '#64748b' }}>
                    Dự án này không có báo cáo nghiên cứu thị trường (R&D).
                  </div>
                )
              ) : activeTab === 'video' ? (
                <MediaStudioTab
                  selectedId={selectedId}
                  timelineScenes={timelineScenes}
                  missionFiles={selectedMission?.files}
                  subtitlesSrt={subtitlesSrt}
                  manifestJson={manifestJson}
                  hasCleanImages={hasCleanImages}
                  isGeneratingImages={isGeneratingImages}
                  imagesRefreshTick={imagesRefreshTick}
                  patchingScene={patchingScene}
                  copiedKey={copiedKey}
                  onGenerateImages={onGenerateImages}
                  onPatchScene={(sceneNumber) => {
                    setPatchingScene(sceneNumber);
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
