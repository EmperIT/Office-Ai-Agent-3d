import React from 'react';
import { type AgentState, AGENT_META } from '../../types/office';

interface Props {
  agentId: string;
  data: AgentState;
  availableModels: string[];
  artifacts: Record<string, string>;
  onChangeModel: (agentId: string, newModel: string) => void;
  onClose: () => void;
}

export const XRayPanel: React.FC<Props> = ({
  agentId, data, availableModels, artifacts, onChangeModel, onClose
}) => (
  <div style={{
    position: 'absolute', top: 16, right: 16, width: '350px', maxHeight: '80vh', overflowY: 'auto',
    background: 'rgba(11, 17, 32, 0.96)', backdropFilter: 'blur(12px)',
    border: '1px solid #38bdf8', borderRadius: '10px', padding: '14px', zIndex: 25
  }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
      <strong style={{ fontSize: '13px', color: '#38bdf8' }}>🔍 X-RAY: {AGENT_META[agentId]?.name.toUpperCase()}</strong>
      <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>✕</button>
    </div>

    <div style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '10px', color: '#cbd5e1' }}>
      <div><strong>Khu vực:</strong> {data.zone}</div>

      {/* Dropdown chọn Model nóng từ danh sách API Key */}
      <div>
        <label style={{ display: 'block', fontSize: '10px', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
          CHỌN MODEL THỰC THI (HOT-SWAP):
        </label>
        <select
          value={data.current_model.split(' ')[0]}
          onChange={(e) => onChangeModel(agentId, e.target.value)}
          style={{
            width: '100%', background: '#1e293b', color: '#fbbf24', border: '1px solid #475569',
            borderRadius: '6px', padding: '6px 8px', fontSize: '12px', fontWeight: 600, outline: 'none'
          }}
        >
          {availableModels.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </div>

      <div><strong>Bộ nhớ Context:</strong> {data.context_tokens.toLocaleString()} / 16,000 tokens</div>

      <div style={{ borderTop: '1px solid #1e293b', paddingTop: '8px' }}>
        <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 700, marginBottom: '6px' }}>
          HỒ SƠ BÀN GIAO (ARTIFACTS):
        </div>
        {(data.active_artifacts || []).length > 0 ? (
          data.active_artifacts.map((filename) => (
            <details key={filename} style={{ marginBottom: '6px', background: '#111827', padding: '6px 8px', borderRadius: '6px', border: '1px solid #1e293b' }}>
              <summary style={{ cursor: 'pointer', color: '#4ade80', fontSize: '11px', fontWeight: 600 }}>
                📄 {filename}
              </summary>
              <pre style={{
                marginTop: '6px', fontSize: '10px', color: '#cbd5e1', whiteSpace: 'pre-wrap',
                maxHeight: '160px', overflowY: 'auto', background: '#070b14', padding: '6px', borderRadius: '4px'
              }}>
                {artifacts[filename] || 'Đang tải dữ liệu...'}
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