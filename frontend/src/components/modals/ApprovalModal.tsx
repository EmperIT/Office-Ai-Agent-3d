import React, { useMemo, useState } from 'react';
import { type PendingApproval, type VoiceOption } from '../../types/office';

interface Props {
  pendingApproval: PendingApproval;
  initialContent: string;
  planContent?: string;
  voices: VoiceOption[];
  isDiscussing?: boolean;
  onDiscussDispatch?: (feedback: string) => void;
  onApprove: (editedContent: string, ttsVoice?: string, targetFloors?: string[]) => void;
}

interface StoryboardScene {
  scene_number: number;
  duration_sec: number;
  media_type?: 'video' | 'image';
  visual_prompt: string;
  voiceover_vi: string;
}

interface DispatchPlan {
  target_floors: string[];
  coordination_summary_vi: string;
  pipeline: string[];
  research_focus: string;
  video_angle: string;
  hook_strategy: string;
  target_platform: string;
  dev_brief: string;
}

function parseDispatchPlan(raw: string): DispatchPlan {
  const cleaned = (raw || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  try {
    const d = JSON.parse(cleaned) as Record<string, unknown>;
    const rawFloors = Array.isArray(d.target_floors) ? d.target_floors.map(String) : ['video_floor'];
    const target_floors = rawFloors.filter((f) => f === 'video_floor' || f === 'dev_floor');
    return {
      target_floors: target_floors.length > 0 ? target_floors : ['video_floor'],
      coordination_summary_vi: String(d.coordination_summary_vi || ''),
      pipeline: Array.isArray(d.pipeline) ? d.pipeline.map(String) : [],
      research_focus: String(d.research_focus || ''),
      video_angle: String(d.video_angle || ''),
      hook_strategy: String(d.hook_strategy || ''),
      target_platform: String(d.target_platform || ''),
      dev_brief: String(d.dev_brief || ''),
    };
  } catch {
    return {
      target_floors: ['video_floor'],
      coordination_summary_vi: raw || 'Chưa đọc được kế hoạch JSON.',
      pipeline: [],
      research_focus: '',
      video_angle: '',
      hook_strategy: '',
      target_platform: '',
      dev_brief: '',
    };
  }
}

function parseStoryboard(raw: string): { styleBible: string; scenes: StoryboardScene[]; valid: boolean } {
  const cleaned = (raw || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  if (!cleaned) return { styleBible: '', scenes: [], valid: false };
  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown> | unknown[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.scenes)
        ? parsed.scenes
        : null;
    if (!list) return { styleBible: '', scenes: [], valid: false };
    const styleBible = !Array.isArray(parsed) && parsed?.style_bible ? String(parsed.style_bible) : '';
    const scenes: StoryboardScene[] = list.map((rawItem: unknown, idx: number) => {
      const item = (rawItem && typeof rawItem === 'object' ? rawItem : {}) as Record<string, unknown>;
      return {
        scene_number: Number(item.scene_number ?? idx + 1),
        duration_sec: Number(item.duration_sec ?? 5),
        media_type: item.media_type === 'video' ? 'video' : 'image',
        visual_prompt: String(item.visual_prompt ?? ''),
        voiceover_vi: String(item.voiceover_vi ?? ''),
      };
    });
    return { styleBible, scenes, valid: true };
  } catch {
    return { styleBible: '', scenes: [], valid: false };
  }
}

export const ApprovalModal: React.FC<Props> = ({
  pendingApproval,
  initialContent,
  planContent,
  voices,
  isDiscussing = false,
  onDiscussDispatch,
  onApprove,
}) => {
  const isDispatchGate =
    pendingApproval.gate_type === 'DISPATCH' || pendingApproval.artifact === 'project_plan.json';
  const isStrategyGate =
    pendingApproval.gate_type === 'STRATEGY' || pendingApproval.artifact === 'market_brief.md';

  const initialPlan = useMemo(
    () => (isDispatchGate ? parseDispatchPlan(initialContent) : null),
    [initialContent, isDispatchGate]
  );

  const [targetFloors, setTargetFloors] = useState<string[]>(initialPlan?.target_floors || ['video_floor']);
  const [videoAngle, setVideoAngle] = useState(initialPlan?.video_angle || '');
  const [researchFocus, setResearchFocus] = useState(initialPlan?.research_focus || '');
  const [devBrief, setDevBrief] = useState(initialPlan?.dev_brief || '');
  const [discussInput, setDiscussInput] = useState('');

  const initialParsed = useMemo(
    () => (isDispatchGate || isStrategyGate ? { styleBible: '', scenes: [], valid: false } : parseStoryboard(initialContent)),
    [initialContent, isDispatchGate, isStrategyGate]
  );
  const [scenes, setScenes] = useState<StoryboardScene[]>(initialParsed.scenes);
  const [rawText, setRawText] = useState(initialContent);
  const [selectedVoice, setSelectedVoice] = useState<string>(
    pendingApproval?.style_kit?.tts_voice || voices[0]?.id || 'vi-VN-NamMinhNeural'
  );

  const styleBible = initialParsed.styleBible;
  const isValidJson = !isDispatchGate && !isStrategyGate && initialParsed.valid;
  const totalDuration = scenes.reduce((acc, s) => acc + (Number.isFinite(s.duration_sec) ? s.duration_sec : 0), 0);

  const toggleFloor = (floor: 'video_floor' | 'dev_floor') => {
    setTargetFloors((prev) => {
      if (prev.includes(floor)) {
        const next = prev.filter((f) => f !== floor);
        return next.length > 0 ? next : prev;
      }
      return [...prev, floor];
    });
  };

  const handleDiscussSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!discussInput.trim() || !onDiscussDispatch || isDiscussing) return;
    onDiscussDispatch(discussInput.trim());
    setDiscussInput('');
  };

  const handleVoiceoverChange = (index: number, value: string) => {
    setScenes((prev) =>
      prev.map((scene, idx) => (idx === index ? { ...scene, voiceover_vi: value } : scene))
    );
  };

  const handleVisualChange = (index: number, value: string) => {
    setScenes((prev) =>
      prev.map((scene, idx) => (idx === index ? { ...scene, visual_prompt: value } : scene))
    );
  };

  const handleDurationChange = (index: number, value: string) => {
    const num = Math.max(1, Number(value) || 1);
    setScenes((prev) =>
      prev.map((scene, idx) => (idx === index ? { ...scene, duration_sec: num } : scene))
    );
  };

  const handleMediaTypeChange = (index: number, value: 'video' | 'image') => {
    setScenes((prev) =>
      prev.map((scene, idx) => (idx === index ? { ...scene, media_type: value } : scene))
    );
  };

  const handleConfirm = () => {
    if (isDispatchGate && initialPlan) {
      const updatedPlan = {
        ...initialPlan,
        target_floors: targetFloors,
        research_focus: researchFocus,
        video_angle: videoAngle,
        dev_brief: devBrief,
      };
      onApprove(JSON.stringify(updatedPlan, null, 2), undefined, targetFloors);
      return;
    }
    if (isStrategyGate || !isValidJson) {
      onApprove(rawText, isStrategyGate ? undefined : selectedVoice);
      return;
    }
    onApprove(JSON.stringify({ style_bible: styleBible, scenes }, null, 2), selectedVoice);
  };

  const headerColor = isDispatchGate ? '#0284c7' : isStrategyGate ? '#b45309' : '#1d4ed8';

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 40,
        padding: '20px',
      }}
    >
      <div
        style={{
          width: 'min(820px, 95vw)',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#ffffff',
          border: `2px solid ${headerColor}`,
          borderRadius: '16px',
          padding: '18px 20px',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <h3 style={{ fontSize: '16px', color: headerColor, fontWeight: 800 }}>
            {isDispatchGate
              ? '💠 Tổng Điều Phối — Trình Kế hoạch & Bàn luận Chốt Tầng'
              : isStrategyGate
                ? '🔒 Cổng #1 (Tầng 1): Kiểm Duyệt Chiến Lược & Hook'
                : '🔒 Cổng #2 (Tầng 1): Kiểm Duyệt Kịch Bản & Giọng Đọc'}
          </h3>
          {isValidJson && (
            <span
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                color: '#1d4ed8',
                fontSize: '11px',
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: '999px',
              }}
            >
              {scenes.length} phân cảnh • Ước tính {totalDuration}s
            </span>
          )}
        </div>

        <p style={{ fontSize: '12.5px', color: '#475569', marginBottom: '12px' }}>
          {pendingApproval.message}
        </p>

        {isDispatchGate && initialPlan ? (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '4px' }}>
            {/* Coordination Proposal Card */}
            <div
              style={{
                background: '#f0f9ff',
                border: '1px solid #bae6fd',
                borderRadius: '12px',
                padding: '12px 14px',
              }}
            >
              <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#0369a1', marginBottom: '5px' }}>
                💬 ĐỀ XUẤT TỪ TỔNG ĐIỀU PHỐI:
              </div>
              <div style={{ fontSize: '13px', color: '#0f172a', lineHeight: 1.55 }}>
                {initialPlan.coordination_summary_vi}
              </div>
            </div>

            {/* Floor Assignment Checkboxes */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
              }}
            >
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: targetFloors.includes('video_floor') ? '#eff6ff' : '#f8fafc',
                  border: targetFloors.includes('video_floor') ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={targetFloors.includes('video_floor')}
                  onChange={() => toggleFloor('video_floor')}
                />
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#1d4ed8' }}>
                    🎬 Tầng 1: Xưởng Video AI
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    R&D Hook, Kịch bản, Voice TTS, Ảnh sạch, MP4 & CapCut
                  </div>
                </div>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: targetFloors.includes('dev_floor') ? '#ecfdf5' : '#f8fafc',
                  border: targetFloors.includes('dev_floor') ? '1.5px solid #10b981' : '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={targetFloors.includes('dev_floor')}
                  onChange={() => toggleFloor('dev_floor')}
                />
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#047857' }}>
                    💻 Tầng 2: Phòng Dev (Gửi Backlog)
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    Gửi yêu cầu kỹ thuật vào Hàng đợi Tầng 2 cho team Dev
                  </div>
                </div>
              </label>
            </div>

            {/* Editable Briefs per Floor */}
            {targetFloors.includes('video_floor') && (
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#1d4ed8' }}>
                  🎬 ĐẦU VÀO GIAO XUỐNG TẦNG 1 (CÓ THỂ SỬA TRỰC TIẾP):
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#64748b', marginBottom: '3px' }}>
                    Hướng nghiên cứu R&D (nếu có):
                  </label>
                  <input
                    value={researchFocus}
                    onChange={(e) => setResearchFocus(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      padding: '6px 10px',
                      fontSize: '12px',
                      color: '#0f172a',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: '#64748b', marginBottom: '3px' }}>
                    Góc độ Video giao Đạo diễn:
                  </label>
                  <textarea
                    rows={2}
                    value={videoAngle}
                    onChange={(e) => setVideoAngle(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      padding: '6px 10px',
                      fontSize: '12px',
                      color: '#0f172a',
                    }}
                  />
                </div>
              </div>
            )}

            {targetFloors.includes('dev_floor') && (
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: '10px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <label style={{ fontSize: '11px', fontWeight: 800, color: '#047857' }}>
                  💻 ĐẦU VÀO GỬI LÊN TẦNG 2 (NHIỆM VỤ CHO TEAM KỸ THUẬT):
                </label>
                <textarea
                  rows={2}
                  value={devBrief}
                  onChange={(e) => setDevBrief(e.target.value)}
                  placeholder="Mô tả tool hoặc phần mềm cần team Dev Tầng 2 xây dựng..."
                  style={{
                    width: '100%',
                    background: '#ffffff',
                    border: '1px solid #86efac',
                    borderRadius: '8px',
                    padding: '6px 10px',
                    fontSize: '12px',
                    color: '#0f172a',
                  }}
                />
              </div>
            )}

            {/* Multi-turn Discussion Form with Master Coordinator */}
            {onDiscussDispatch && (
              <form
                onSubmit={handleDiscussSubmit}
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <label style={{ fontSize: '10.5px', fontWeight: 800, color: '#b45309' }}>
                  🗣️ BÀN LUẬN / YÊU CẦU ĐIỀU PHỐI SỬA LẠI KẾ HOẠCH (TRƯỚC KHI CHỐT):
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    value={discussInput}
                    onChange={(e) => setDiscussInput(e.target.value)}
                    disabled={isDiscussing}
                    placeholder="VD: Bỏ phần Dev đi, chỉ làm Video TikTok tập trung vào review thực tế..."
                    style={{
                      flex: 1,
                      background: '#ffffff',
                      border: '1px solid #fcd34d',
                      borderRadius: '8px',
                      padding: '7px 10px',
                      fontSize: '12.5px',
                      color: '#0f172a',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={isDiscussing || !discussInput.trim()}
                    style={{
                      background: isDiscussing || !discussInput.trim() ? '#cbd5e1' : '#f59e0b',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '7px 14px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: isDiscussing || !discussInput.trim() ? 'not-allowed' : 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isDiscussing ? '⏳ Đang chỉnh...' : 'Gửi góp ý'}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : isStrategyGate ? (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {planContent && (
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '10px 12px',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#2563eb', marginBottom: '4px' }}>
                  📋 KẾ HOẠCH ĐÃ CHỐT TỪ ĐIỀU PHỐI:
                </div>
                <pre style={{ margin: 0, fontSize: '11.5px', color: '#334155', whiteSpace: 'pre-wrap' }}>
                  {planContent}
                </pre>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '10px', fontWeight: 800, color: '#059669', marginBottom: '4px' }}>
                📊 BÁO CÁO CHIẾN LƯỢC & HOOK (CHỈNH SỬA TRƯỚC KHI ĐẠO DIỄN VIẾT KỊCH BẢN):
              </label>
              <textarea
                rows={12}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                style={{
                  width: '100%',
                  background: '#f8fafc',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  fontSize: '12.5px',
                  lineHeight: 1.55,
                  outline: 'none',
                }}
              />
            </div>
          </div>
        ) : (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: styleBible ? '260px 1fr' : '1fr',
                gap: '10px',
                marginBottom: '12px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '10px 12px',
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '10px', fontWeight: 800, color: '#0891b2', marginBottom: '4px' }}>
                  🎙️ GIỌNG ĐỌC EDGE-TTS:
                </label>
                <select
                  value={selectedVoice}
                  onChange={(e) => setSelectedVoice(e.target.value)}
                  style={{
                    width: '100%',
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '6px 8px',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: '#0f172a',
                  }}
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              {styleBible && (
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#7c3aed', marginBottom: '4px' }}>
                    🎨 STYLE BIBLE (ĐỒNG NHẤT HÌNH ẢNH):
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#334155', lineHeight: 1.4 }}>{styleBible}</div>
                </div>
              )}
            </div>

            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                paddingRight: '4px',
              }}
            >
              {isValidJson ? (
                scenes.map((scene, idx) => (
                  <div
                    key={`${scene.scene_number}-${idx}`}
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 800, color: '#7c3aed' }}>
                          Cảnh #{scene.scene_number}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleMediaTypeChange(idx, scene.media_type === 'video' ? 'image' : 'video')
                          }
                          title="Đổi chế độ sinh cảnh: Flow Video tốn credit hơn cho cảnh cần chuyển động mạnh; Ảnh + FFmpeg tiết kiệm hơn cho cảnh tĩnh"
                          style={{
                            background: scene.media_type === 'video' ? '#fdf4ff' : '#f0fdf4',
                            color: scene.media_type === 'video' ? '#a21caf' : '#15803d',
                            border: scene.media_type === 'video' ? '1px solid #e879f9' : '1px solid #86efac',
                            borderRadius: '999px',
                            padding: '2px 10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {scene.media_type === 'video' ? '🎥 Flow Video' : '🖼️ Ảnh + FFmpeg'}
                        </button>
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#64748b' }}>
                        <span>Ước tính (giây):</span>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          value={scene.duration_sec}
                          onChange={(e) => handleDurationChange(idx, e.target.value)}
                          style={{
                            width: '60px',
                            background: '#ffffff',
                            color: '#2563eb',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            padding: '3px 6px',
                            fontSize: '12px',
                            fontWeight: 700,
                            textAlign: 'center',
                          }}
                        />
                      </label>
                    </div>

                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: '10px',
                          color: '#059669',
                          fontWeight: 800,
                          marginBottom: '4px',
                        }}
                      >
                        LỜI THOẠI TIẾNG VIỆT (EDGE-TTS):
                      </label>
                      <textarea
                        rows={2}
                        value={scene.voiceover_vi}
                        onChange={(e) => handleVoiceoverChange(idx, e.target.value)}
                        style={{
                          width: '100%',
                          background: '#ffffff',
                          color: '#0f172a',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          padding: '8px 10px',
                          fontSize: '13px',
                          lineHeight: 1.45,
                          resize: 'vertical',
                          outline: 'none',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '10px', color: '#64748b', fontWeight: 700, marginBottom: '4px' }}>
                        VISUAL PROMPT (TIẾNG ANH):
                      </label>
                      <textarea
                        rows={2}
                        value={scene.visual_prompt}
                        onChange={(e) => handleVisualChange(idx, e.target.value)}
                        style={{
                          width: '100%',
                          background: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          padding: '7px 10px',
                          fontSize: '12px',
                          color: '#334155',
                          lineHeight: 1.45,
                          resize: 'vertical',
                          outline: 'none',
                        }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <textarea
                  rows={10}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  style={{
                    width: '100%',
                    background: '#f8fafc',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '10px',
                    fontSize: '12px',
                    fontFamily: 'monospace',
                  }}
                />
              )}
            </div>
          </>
        )}

        <button
          onClick={handleConfirm}
          disabled={isDiscussing}
          style={{
            marginTop: '14px',
            width: '100%',
            padding: '12px',
            background: '#16a34a',
            color: '#ffffff',
            fontWeight: 800,
            fontSize: '13px',
            border: 'none',
            borderRadius: '10px',
            cursor: isDiscussing ? 'wait' : 'pointer',
            boxShadow: '0 4px 12px rgba(22, 163, 74, 0.28)',
          }}
        >
          {pendingApproval.action_label || '✓ Chốt & Tiếp tục'}
        </button>
      </div>
    </div>
  );
};
