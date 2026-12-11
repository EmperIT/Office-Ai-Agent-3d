import React, { useMemo, useState } from 'react';
import { type PendingApproval, type VoiceOption } from '../../types/office';

interface Props {
  pendingApproval: PendingApproval;
  initialContent: string;
  planContent?: string;
  voices: VoiceOption[];
  onApprove: (editedContent: string, ttsVoice?: string) => void;
}

interface StoryboardScene {
  scene_number: number;
  duration_sec: number;
  visual_prompt: string;
  voiceover_vi: string;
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
  onApprove,
}) => {
  const isStrategyGate = pendingApproval.gate_type === 'STRATEGY' || pendingApproval.artifact === 'market_brief.md';

  const initialParsed = useMemo(
    () => (isStrategyGate ? { styleBible: '', scenes: [], valid: false } : parseStoryboard(initialContent)),
    [initialContent, isStrategyGate]
  );
  const [scenes, setScenes] = useState<StoryboardScene[]>(initialParsed.scenes);
  const [rawText, setRawText] = useState(initialContent);
  const [selectedVoice, setSelectedVoice] = useState<string>(
    pendingApproval?.style_kit?.tts_voice || voices[0]?.id || 'vi-VN-NamMinhNeural'
  );

  const styleBible = initialParsed.styleBible;
  const isValidJson = !isStrategyGate && initialParsed.valid;
  const totalDuration = scenes.reduce((acc, s) => acc + (Number.isFinite(s.duration_sec) ? s.duration_sec : 0), 0);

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

  const handleConfirm = () => {
    if (isStrategyGate || !isValidJson) {
      onApprove(rawText, isStrategyGate ? undefined : selectedVoice);
      return;
    }
    onApprove(JSON.stringify({ style_bible: styleBible, scenes }, null, 2), selectedVoice);
  };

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
          width: 'min(780px, 95vw)',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#ffffff',
          border: `2px solid ${isStrategyGate ? '#f59e0b' : '#2563eb'}`,
          borderRadius: '16px',
          padding: '18px 20px',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <h3 style={{ fontSize: '16px', color: isStrategyGate ? '#b45309' : '#1d4ed8', fontWeight: 800 }}>
            {isStrategyGate
              ? '🔒 Cổng #1: Kiểm Duyệt Chiến Lược & Hook (Trước khi viết Kịch bản)'
              : '🔒 Cổng #2: Kiểm Duyệt Kịch Bản & Giọng Đọc (Trước khi Sản xuất)'}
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

        {isStrategyGate ? (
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
                  📋 KẾ HOẠCH TỪ ĐIỀU PHỐI AI (project_plan.json):
                </div>
                <pre style={{ margin: 0, fontSize: '11.5px', color: '#334155', whiteSpace: 'pre-wrap' }}>
                  {planContent}
                </pre>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '10px', fontWeight: 800, color: '#059669', marginBottom: '4px' }}>
                📊 BÁO CÁO CHIẾN LƯỢC & HOOK (CÓ THỂ CHỈNH SỬA TRỰC TIẾP TRƯỚC KHI ĐẠO DIỄN VIẾT KỊCH BẢN):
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '13px', fontWeight: 800, color: '#7c3aed' }}>
                        Cảnh #{scene.scene_number}
                      </span>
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
                        LỜI THOẠI TIẾNG VIỆT (SẼ ĐƯỢC ĐỌC BẰNG EDGE-TTS & CĂN ĐÚNG NHỊP):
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
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(22, 163, 74, 0.28)',
          }}
        >
          {pendingApproval.action_label || '✓ Phê duyệt & Tiếp tục'}
        </button>
      </div>
    </div>
  );
};
