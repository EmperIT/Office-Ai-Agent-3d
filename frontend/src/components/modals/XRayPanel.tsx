import React, { useState } from 'react';
import {
  type AgentMetadata,
  type AgentScreenFrame,
  type AgentState,
  type ThinkingLevel,
  AGENT_META,
  THINKING_LEVELS,
} from '../../types/office';

interface Props {
  agentId: string;
  missionId: string;
  data: AgentState;
  screen?: AgentScreenFrame;
  availableModels: string[];
  artifacts: Record<string, string>;
  agentMeta?: Record<string, AgentMetadata>;
  onUpdateConfig: (agentId: string, patch: { model?: string; thinking_level?: ThinkingLevel }) => void;
  onPatchArtifact: (
    missionId: string,
    agentId: string,
    instruction: string,
    targetScene?: number
  ) => void;
  onClose: () => void;
}

const PRIORITY_GEN4_MODELS = ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon'];
const IMAGE_MODELS = ['gemini-2.5-flash-image', 'imagen-3.0-generate-002'];
const LOCAL_TOOL_AGENTS = new Set(['voice_producer', 'video_editor']);
const PATCHABLE_AGENTS = new Set(['ceo', 'trend_hunter', 'media_director', 'visual_artist', 'capcut_producer', 'qa_publisher']);

export const XRayPanel: React.FC<Props> = ({
  agentId,
  missionId,
  data,
  screen,
  availableModels,
  artifacts,
  agentMeta = AGENT_META,
  onUpdateConfig,
  onPatchArtifact,
  onClose,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [patchText, setPatchText] = useState('');
  const [targetScene, setTargetScene] = useState<number>(1);

  const currentModel = data.current_model.split(' ')[0];
  const gen4Models = availableModels.filter((m) => m.startsWith('gemini-4') || m.startsWith('gemini-5'));
  const isLocalTool = LOCAL_TOOL_AGENTS.has(agentId);
  const orderedModels = isLocalTool
    ? [currentModel]
    : agentId === 'visual_artist'
      ? IMAGE_MODELS
      : [
          ...PRIORITY_GEN4_MODELS.filter((m) => gen4Models.length === 0 || gen4Models.includes(m)),
          ...gen4Models.filter((m) => !PRIORITY_GEN4_MODELS.includes(m)),
        ];
  const modelOptions = orderedModels.includes(currentModel)
    ? orderedModels
    : [currentModel, ...orderedModels];

  const handlePatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patchText.trim() || !missionId) return;
    onPatchArtifact(
      missionId,
      agentId,
      patchText,
      agentId === 'visual_artist' ? targetScene : undefined
    );
    setPatchText('');
  };

  return (
    <div
      style={{
        position: 'absolute',
        top: 62,
        right: 16,
        width: expanded ? 'min(680px, 90vw)' : '410px',
        maxHeight: '80vh',
        overflowY: 'auto',
        background: 'rgba(255, 255, 255, 0.97)',
        backdropFilter: 'blur(12px)',
        border: '1px solid #cbd5e1',
        borderRadius: '14px',
        padding: '14px',
        zIndex: 25,
        boxShadow: '0 16px 40px rgba(15, 23, 42, 0.16)',
        transition: 'width 0.2s ease',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <strong style={{ fontSize: '13px', color: '#1d4ed8' }}>
          🔍 CHI TIẾT NHÂN SỰ: {(agentMeta[agentId]?.name || agentId).toUpperCase()}
        </strong>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            onClick={() => setExpanded((v) => !v)}
            style={{
              background: '#f1f5f9',
              border: '1px solid #cbd5e1',
              color: '#334155',
              borderRadius: '6px',
              padding: '3px 8px',
              fontSize: '10.5px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {expanded ? '🗗 Thu gọn' : '⛶ Phóng to'}
          </button>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '14px' }}
          >
            ✕
          </button>
        </div>
      </div>

      <div style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '10px', color: '#334155' }}>
        <div>
          <strong>Phòng ban:</strong> {data.zone}
          {data.status === 'MOVING' && data.target_zone ? ` → ${data.target_zone}` : ''}
        </div>

        {!isLocalTool && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '10px',
                  color: '#64748b',
                  fontWeight: 700,
                  marginBottom: '4px',
                }}
              >
                MODEL (HOT-SWAP):
              </label>
              <select
                value={currentModel}
                onChange={(e) => onUpdateConfig(agentId, { model: e.target.value })}
                style={{
                  width: '100%',
                  background: '#f8fafc',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '6px 8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  outline: 'none',
                }}
              >
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '10px',
                  color: '#64748b',
                  fontWeight: 700,
                  marginBottom: '4px',
                }}
              >
                THINKING LEVEL:
              </label>
              <select
                value={data.thinking_level || 'LOW'}
                onChange={(e) =>
                  onUpdateConfig(agentId, { thinking_level: e.target.value as ThinkingLevel })
                }
                style={{
                  width: '100%',
                  background: '#f8fafc',
                  color: '#1d4ed8',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '6px 8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  outline: 'none',
                }}
              >
                {THINKING_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Live View Screen */}
        <div
          style={{
            background: '#0f172a',
            border: '1px solid #334155',
            borderRadius: '10px',
            padding: '10px',
          }}
        >
          <div style={{ fontSize: '10px', fontWeight: 800, color: '#38bdf8', marginBottom: '6px' }}>
            🖥️ MÀN HÌNH LÀM VIỆC TRỰC TIẾP (LIVE VIEW)
          </div>
          {screen?.mode === 'IMAGE' && screen.content ? (
            <img
              src={`data:image/jpeg;base64,${screen.content}`}
              alt="Live Browser Stream"
              style={{
                width: '100%',
                maxHeight: expanded ? '340px' : '200px',
                objectFit: 'contain',
                borderRadius: '6px',
                background: '#000',
              }}
            />
          ) : (
            <pre
              style={{
                margin: 0,
                fontFamily: 'monospace',
                fontSize: '11px',
                lineHeight: 1.45,
                color: '#a7f3d0',
                whiteSpace: 'pre-wrap',
                maxHeight: expanded ? '260px' : '150px',
                overflowY: 'auto',
              }}
            >
              {screen?.content || `$ ${agentId} --standby\n> Sẵn sàng nhận tác vụ...`}
            </pre>
          )}
        </div>

        {/* Stateful Patching Form */}
        {PATCHABLE_AGENTS.has(agentId) && (
          <form
            onSubmit={handlePatchSubmit}
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <label style={{ fontSize: '10px', fontWeight: 800, color: '#d97706' }}>
              ✏️ YÊU CẦU SỬA CỤC BỘ (GIỮ NGUYÊN NGỮ CẢNH):
            </label>
            {agentId === 'visual_artist' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
                <span style={{ color: '#64748b' }}>Cảnh số:</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={targetScene}
                  onChange={(e) => setTargetScene(Math.max(1, Number(e.target.value) || 1))}
                  style={{
                    width: '56px',
                    background: '#ffffff',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '2px 6px',
                    fontSize: '11px',
                  }}
                />
              </div>
            )}
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                value={patchText}
                onChange={(e) => setPatchText(e.target.value)}
                placeholder={
                  !missionId
                    ? 'Chạy 1 video trước để sửa cục bộ'
                    : agentId === 'capcut_producer'
                      ? 'VD: Cảnh 1 zoom 1.35x, chữ vàng viền đen, nhạc nền 12%...'
                      : 'VD: Sửa hook cảnh 1 gắt hơn, hoặc vẽ lại tone sáng hơn...'
                }
                disabled={!missionId}
                style={{
                  flex: 1,
                  background: '#ffffff',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '6px 8px',
                  fontSize: '11.5px',
                  outline: 'none',
                }}
              />
              <button
                type="submit"
                disabled={!missionId || !patchText.trim()}
                style={{
                  background: missionId && patchText.trim() ? '#2563eb' : '#cbd5e1',
                  color: '#ffffff',
                  fontWeight: 700,
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '11px',
                  cursor: missionId && patchText.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                Sửa ngay
              </button>
            </div>
          </form>
        )}

        <div style={{ fontSize: '11.5px', color: '#475569' }}>
          <strong>Context Token:</strong> {data.context_tokens.toLocaleString()} / 16,000
        </div>

        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '8px' }}>
          <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, marginBottom: '6px' }}>
            HỒ SƠ BÀN GIAO (ARTIFACTS):
          </div>
          {(data.active_artifacts || []).length > 0 ? (
            data.active_artifacts.map((filename) => (
              <details
                key={filename}
                style={{
                  marginBottom: '6px',
                  background: '#f8fafc',
                  padding: '6px 8px',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                }}
              >
                <summary style={{ cursor: 'pointer', color: '#059669', fontSize: '11.5px', fontWeight: 700 }}>
                  📄 {filename}
                </summary>
                <pre
                  style={{
                    marginTop: '6px',
                    fontSize: '10.5px',
                    color: '#334155',
                    whiteSpace: 'pre-wrap',
                    maxHeight: '160px',
                    overflowY: 'auto',
                    background: '#ffffff',
                    padding: '6px',
                    borderRadius: '6px',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  {artifacts[filename] || 'File media nhị phân — xem trong Kết quả Video & Kho'}
                </pre>
              </details>
            ))
          ) : (
            <div style={{ color: '#94a3b8', fontSize: '11px' }}>Chưa có hồ sơ bàn giao</div>
          )}
        </div>
      </div>
    </div>
  );
};
