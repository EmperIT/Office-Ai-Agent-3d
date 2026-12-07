import React, { useEffect, useState } from 'react';

interface Props {
  pendingApproval: any;
  initialContent: string;
  onApprove: (editedContent: string) => void;
}

interface StoryboardScene {
  scene_number: number;
  duration_sec: number;
  visual_prompt: string;
  voiceover_vi: string;
}

function parseStoryboard(raw: string): { scenes: StoryboardScene[]; valid: boolean } {
  const cleaned = (raw || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  if (!cleaned) return { scenes: [], valid: false };
  try {
    const parsed = JSON.parse(cleaned);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.scenes) ? parsed.scenes : null;
    if (!list) return { scenes: [], valid: false };
    const scenes: StoryboardScene[] = list.map((item: any, idx: number) => ({
      scene_number: Number(item?.scene_number ?? idx + 1),
      duration_sec: Number(item?.duration_sec ?? 5),
      visual_prompt: String(item?.visual_prompt ?? ''),
      voiceover_vi: String(item?.voiceover_vi ?? ''),
    }));
    return { scenes, valid: true };
  } catch {
    return { scenes: [], valid: false };
  }
}

export const ApprovalModal: React.FC<Props> = ({ pendingApproval, initialContent, onApprove }) => {
  const [scenes, setScenes] = useState<StoryboardScene[]>([]);
  const [isValidJson, setIsValidJson] = useState(true);
  const [rawFallback, setRawFallback] = useState(initialContent);

  useEffect(() => {
    const result = parseStoryboard(initialContent);
    setScenes(result.scenes);
    setIsValidJson(result.valid);
    setRawFallback(initialContent);
  }, [initialContent]);

  const totalDuration = scenes.reduce((acc, s) => acc + (Number.isFinite(s.duration_sec) ? s.duration_sec : 0), 0);

  const handleVoiceoverChange = (index: number, value: string) => {
    setScenes((prev) =>
      prev.map((scene, idx) => (idx === index ? { ...scene, voiceover_vi: value } : scene))
    );
  };

  const handleDurationChange = (index: number, value: string) => {
    const num = Math.max(1, Number(value) || 1);
    setScenes((prev) =>
      prev.map((scene, idx) => (idx === index ? { ...scene, duration_sec: num } : scene))
    );
  };

  const handleConfirm = () => {
    if (!isValidJson) {
      onApprove(rawFallback);
      return;
    }
    onApprove(JSON.stringify({ scenes }, null, 2));
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(2, 6, 23, 0.72)',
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
          width: 'min(760px, 95vw)',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#0b1120',
          border: '2px solid #f59e0b',
          borderRadius: '14px',
          padding: '18px 20px',
          boxShadow: '0 25px 60px rgba(0,0,0,0.85)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <h3 style={{ fontSize: '16px', color: '#fbbf24', fontWeight: 800 }}>
            🎬 Cổng Kiểm Duyệt Kịch Bản Video
          </h3>
          {isValidJson && (
            <span
              style={{
                background: 'rgba(245, 158, 11, 0.15)',
                border: '1px solid #f59e0b',
                color: '#fde68a',
                fontSize: '11px',
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: '999px',
              }}
            >
              {scenes.length} phân cảnh • Tổng {totalDuration}s
            </span>
          )}
        </div>

        <p style={{ fontSize: '12px', color: '#cbd5e1', marginBottom: '12px' }}>
          {pendingApproval.message}
        </p>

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
                  background: '#111827',
                  border: '1px solid #334155',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '13px', fontWeight: 800, color: '#c084fc' }}>
                    Cảnh #{scene.scene_number}
                  </span>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#94a3b8' }}>
                    <span>Thời lượng (giây):</span>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={scene.duration_sec}
                      onChange={(e) => handleDurationChange(idx, e.target.value)}
                      style={{
                        width: '60px',
                        background: '#0b1120',
                        color: '#38bdf8',
                        border: '1px solid #475569',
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
                      color: '#4ade80',
                      fontWeight: 700,
                      marginBottom: '4px',
                    }}
                  >
                    LỜI THOẠI TIẾNG VIỆT (VOICEOVER - CÓ THỂ SỬA TRỰC TIẾP):
                  </label>
                  <textarea
                    rows={2}
                    value={scene.voiceover_vi}
                    onChange={(e) => handleVoiceoverChange(idx, e.target.value)}
                    style={{
                      width: '100%',
                      background: '#0b1120',
                      color: '#f8fafc',
                      border: '1px solid #334155',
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
                  <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                    VISUAL PROMPT (TIẾNG ANH):
                  </div>
                  <div
                    style={{
                      background: '#070b14',
                      border: '1px solid #1e293b',
                      borderRadius: '8px',
                      padding: '8px 10px',
                      fontSize: '12px',
                      color: '#cbd5e1',
                      lineHeight: 1.45,
                    }}
                  >
                    {scene.visual_prompt || 'N/A'}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <textarea
              rows={10}
              value={rawFallback}
              onChange={(e) => setRawFallback(e.target.value)}
              style={{
                width: '100%',
                background: '#111827',
                color: '#f8fafc',
                border: '1px solid #334155',
                borderRadius: '8px',
                padding: '10px',
                fontSize: '12px',
                fontFamily: 'monospace',
              }}
            />
          )}
        </div>

        <button
          onClick={handleConfirm}
          style={{
            marginTop: '14px',
            width: '100%',
            padding: '11px',
            background: '#22c55e',
            color: '#052e16',
            fontWeight: 800,
            fontSize: '13px',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
          }}
        >
          {pendingApproval.action_label || '✓ Phê duyệt & Tiếp tục'}
        </button>
      </div>
    </div>
  );
};
