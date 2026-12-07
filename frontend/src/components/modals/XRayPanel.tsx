import React, { useState } from 'react';
import {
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

export const XRayPanel: React.FC<Props> = ({
  agentId,
  missionId,
  data,
  screen,
  availableModels,
  artifacts,
  onUpdateConfig,
  onPatchArtifact,
  onClose,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [patchText, setPatchText] = useState('');
  const [targetScene, setTargetScene] = useState<number>(1);

  const currentModel = data.current_model.split(' ')[0];
  const gen4Models = availableModels.filter((m) => m.startsWith('gemini-4') || m.startsWith('gemini-5'));
  const orderedModels =
    agentId === 'visual_artist'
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
        top: 16,
        right: 16,
        width: expanded ? 'min(680px, 90vw)' : '410px',
        maxHeight: '84vh',
        overflowY: 'auto',
        background: 'rgba(11, 17, 32, 0.96)',
        backdropFilter: 'blur(12px)',
        border: '1px solid #38bdf8',
        borderRadius: '10px',
        padding: '14px',
        zIndex: 25,
        transition: 'width 0.2s ease',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <strong style={{ fontSize: '13px', color: '#38bdf8' }}>
          🔍 X-RAY: {AGENT_META[agentId]?.name.toUpperCase()}
        </strong>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            onClick={() => setExpanded((v) => !v)}
            style={{
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#cbd5e1',
              borderRadius: '5px',
              padding: '2px 8px',
              fontSize: '10px',
              cursor: 'pointer',
            }}
          >
            {expanded ? '🗗 Thu gọn' : '⛶ Phóng to'}
          </button>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>
      </div>

      <div style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '10px', color: '#cbd5e1' }}>
        <div>
          <strong>Khu vực:</strong> {data.zone}
          {data.status === 'MOVING' && data.target_zone ? ` → ${data.target_zone}` : ''}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '10px',
                color: '#94a3b8',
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
                background: '#1e293b',
                color: '#fbbf24',
                border: '1px solid #475569',
                borderRadius: '6px',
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
                color: '#94a3b8',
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
                background: '#1e293b',
                color: '#38bdf8',
                border: '1px solid #475569',
                borderRadius: '6px',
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

        {/* Live View Screen */}
        <div
          style={{
            background: '#050811',
            border: '1px solid #1e293b',
            borderRadius: '8px',
            padding: '8px',
          }}
        >
          <div style={{ fontSize: '10px', fontWeight: 800, color: '#f472b6', marginBottom: '6px' }}>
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
              {screen?.content || `$ ${agentId} --standby\n> Waiting for task stream...`}
            </pre>
          )}
        </div>

        {/* Stateful Patching Form */}
        <form
          onSubmit={handlePatchSubmit}
          style={{
            background: '#0f172a',
            border: '1px solid #334155',
            borderRadius: '8px',
            padding: '10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <label style={{ fontSize: '10px', fontWeight: 800, color: '#fbbf24' }}>
            ✏️ YÊU CẦU AGENT NÀY SỬA LẠI (GIỮ NGUYÊN NGỮ CẢNH):
          </label>
          {agentId === 'visual_artist' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
              <span style={{ color: '#94a3b8' }}>Cảnh số:</span>
              <input
                type="number"
                min={1}
                max={20}
                value={targetScene}
                onChange={(e) => setTargetScene(Math.max(1, Number(e.target.value) || 1))}
                style={{
                  width: '56px',
                  background: '#070b14',
                  color: '#38bdf8',
                  border: '1px solid #475569',
                  borderRadius: '4px',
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
                missionId
                  ? 'VD: Đổi tone màu tối hơn, sửa CTA thành Đăng ký ngay...'
                  : 'Chạy 1 nhiệm vụ trước để có thể sửa cục bộ'
              }
              disabled={!missionId}
              style={{
                flex: 1,
                background: '#070b14',
                color: '#f8fafc',
                border: '1px solid #334155',
                borderRadius: '6px',
                padding: '6px 8px',
                fontSize: '11px',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={!missionId || !patchText.trim()}
              style={{
                background: missionId && patchText.trim() ? '#f59e0b' : '#334155',
                color: '#052e16',
                fontWeight: 800,
                border: 'none',
                borderRadius: '6px',
                padding: '6px 10px',
                fontSize: '11px',
                cursor: missionId && patchText.trim() ? 'pointer' : 'not-allowed',
              }}
            >
              Sửa ngay
            </button>
          </div>
        </form>

        <div>
          <strong>Bộ nhớ Context:</strong> {data.context_tokens.toLocaleString()} / 16,000 tokens
        </div>

        <div style={{ borderTop: '1px solid #1e293b', paddingTop: '8px' }}>
          <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 700, marginBottom: '6px' }}>
            HỒ SƠ BÀN GIAO (ARTIFACTS):
          </div>
          {(data.active_artifacts || []).length > 0 ? (
            data.active_artifacts.map((filename) => (
              <details
                key={filename}
                style={{
                  marginBottom: '6px',
                  background: '#111827',
                  padding: '6px 8px',
                  borderRadius: '6px',
                  border: '1px solid #1e293b',
                }}
              >
                <summary style={{ cursor: 'pointer', color: '#4ade80', fontSize: '11px', fontWeight: 600 }}>
                  📄 {filename}
                </summary>
                <pre
                  style={{
                    marginTop: '6px',
                    fontSize: '10px',
                    color: '#cbd5e1',
                    whiteSpace: 'pre-wrap',
                    maxHeight: '160px',
                    overflowY: 'auto',
                    background: '#070b14',
                    padding: '6px',
                    borderRadius: '4px',
                  }}
                >
                  {artifacts[filename] || 'File nhị phân / xem trong Kho lưu trữ'}
                </pre>
              </details>
            ))
          ) : (
            <div style={{ color: '#64748b', fontSize: '11px' }}>Trống (Đã giải phóng bộ nhớ)</div>
          )}
        </div>
      </div>
    </div>
  );
};
