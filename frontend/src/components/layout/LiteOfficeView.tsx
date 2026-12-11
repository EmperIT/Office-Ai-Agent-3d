import React from 'react';
import { type AgentMetadata, type AgentState, AGENT_META } from '../../types/office';

interface Props {
  agents: Record<string, AgentState>;
  logs: string[];
  pipeline: string[];
  selectedAgent: string | null;
  onSelectAgent: (id: string) => void;
  agentMeta?: Record<string, AgentMetadata>;
}

const STEP_LABELS: Record<string, string> = {
  rnd_research: 'Chiến lược R&D',
  media_storyboard: 'Kịch bản & Style',
  voice_production: 'Thu âm Voice',
  visual_production: 'Họa sĩ AI',
  video_assembly: 'CapCut & MP4',
  qa_publish: 'QA & SEO',
};

export const LiteOfficeView: React.FC<Props> = ({
  agents,
  logs,
  pipeline,
  selectedAgent,
  onSelectAgent,
  agentMeta = AGENT_META,
}) => (
  <div
    style={{
      width: '100%',
      height: '100%',
      padding: '20px 24px 96px',
      overflowY: 'auto',
      display: 'flex',
      flexDirection: 'column',
      gap: '16px',
      background: '#f1f5f9',
    }}
  >
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px',
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '12px 16px',
      }}
    >
      <div>
        <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0284c7' }}>
          ⚡ CHẾ ĐỘ 2D LITE (TIẾT KIỆM GPU / PIN)
        </div>
        <div style={{ fontSize: '11.5px', color: '#64748b' }}>
          Đã tắt WebGL Canvas 3D. Dây chuyền Voice, Ảnh, CapCut & FFmpeg vẫn chạy bình thường.
        </div>
      </div>

      {pipeline.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', flexWrap: 'wrap' }}>
          <span style={{ color: '#64748b', fontWeight: 700 }}>PIPELINE:</span>
          {pipeline.map((step, idx) => (
            <React.Fragment key={step}>
              <span
                style={{
                  background: '#eff6ff',
                  color: '#1d4ed8',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  border: '1px solid #bfdbfe',
                  fontWeight: 700,
                }}
              >
                {STEP_LABELS[step] || step}
              </span>
              {idx < pipeline.length - 1 && <span style={{ color: '#94a3b8' }}>→</span>}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>

    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
        gap: '12px',
      }}
    >
      {Object.entries(agents).map(([id, ag]) => {
        const meta = agentMeta[id];
        const isSelected = selectedAgent === id;
        const pct = Math.min(100, Math.round(((ag.context_tokens || 0) / 16000) * 100));
        const statusColor =
          ag.status === 'MOVING'
            ? '#0891b2'
            : ag.status === 'WORKING'
              ? '#16a34a'
              : ag.status === 'WAITING_APPROVAL'
                ? '#ea580c'
                : '#3b82f6';

        return (
          <div
            key={id}
            onClick={() => onSelectAgent(id)}
            style={{
              background: '#ffffff',
              border: isSelected ? '2px solid #2563eb' : '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '14px',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 800, fontSize: '13px', color: meta?.color || '#0f172a' }}>
                {meta?.name || id}
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: statusColor,
                  border: `1px solid ${statusColor}`,
                  padding: '2px 7px',
                  borderRadius: '999px',
                }}
              >
                {ag.status}
              </span>
            </div>

            <div style={{ fontSize: '11px', color: '#64748b' }}>
              {ag.zone}
              {ag.status === 'MOVING' && ag.target_zone ? ` → ${ag.target_zone}` : ''}
            </div>

            <div style={{ fontSize: '12px', color: '#1e293b', minHeight: '32px' }}>
              {ag.current_task}
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', fontSize: '10px' }}>
              <span
                style={{
                  background: '#f1f5f9',
                  color: '#0f172a',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontWeight: 600,
                }}
              >
                {ag.current_model}
              </span>
              <span
                style={{
                  background: '#eff6ff',
                  color: '#1d4ed8',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontWeight: 600,
                }}
              >
                {ag.thinking_level}
              </span>
            </div>

            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '10px',
                  color: '#64748b',
                  marginBottom: '4px',
                }}
              >
                <span>Context</span>
                <span>{ag.context_tokens.toLocaleString()} / 16,000</span>
              </div>
              <div style={{ height: '5px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    background: pct > 75 ? '#ef4444' : pct > 40 ? '#eab308' : '#22c55e',
                  }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>

    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '12px 14px',
        flex: 1,
        minHeight: '140px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
      }}
    >
      <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748b' }}>
        NHẬT KÝ HOẠT ĐỘNG (LIVE FEED)
      </div>
      <div style={{ fontFamily: 'monospace', fontSize: '12px', color: '#334155', overflowY: 'auto' }}>
        {logs.map((line, i) => (
          <div key={i} style={{ padding: '2px 0' }}>
            {line}
          </div>
        ))}
      </div>
    </div>
  </div>
);
