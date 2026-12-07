import React from 'react';
import { type AgentState, AGENT_META } from '../../types/office';

interface Props {
  agents: Record<string, AgentState>;
  logs: string[];
  pipeline: string[];
  selectedAgent: string | null;
  onSelectAgent: (id: string) => void;
}

const STEP_LABELS: Record<string, string> = {
  rnd_research: 'R&D Research',
  media_storyboard: 'Media + CapCut',
  dev_studio: 'Dev Studio',
};

export const LiteOfficeView: React.FC<Props> = ({
  agents,
  logs,
  pipeline,
  selectedAgent,
  onSelectAgent,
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
      background: 'radial-gradient(circle at top, #0f172a 0%, #070b14 70%)',
    }}
  >
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: '#0b1120',
        border: '1px solid #1e293b',
        borderRadius: '10px',
        padding: '10px 14px',
      }}
    >
      <div>
        <div style={{ fontSize: '12px', fontWeight: 800, color: '#38bdf8' }}>
          ⚡ CHẾ ĐỘ 2D LITE (TIẾT KIỆM GPU / PIN)
        </div>
        <div style={{ fontSize: '11px', color: '#64748b' }}>
          Đã tắt WebGL Canvas 3D. Hệ thống vẫn đồng bộ WebSocket & Artifact theo thời gian thực.
        </div>
      </div>

      {pipeline.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
          <span style={{ color: '#94a3b8', fontWeight: 700 }}>PIPELINE:</span>
          {pipeline.map((step, idx) => (
            <React.Fragment key={step}>
              <span
                style={{
                  background: '#1e293b',
                  color: '#4ade80',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  border: '1px solid #334155',
                  fontWeight: 600,
                }}
              >
                {STEP_LABELS[step] || step}
              </span>
              {idx < pipeline.length - 1 && <span style={{ color: '#64748b' }}>→</span>}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>

    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '12px',
      }}
    >
      {Object.entries(agents).map(([id, ag]) => {
        const meta = AGENT_META[id];
        const isSelected = selectedAgent === id;
        const pct = Math.min(100, Math.round(((ag.context_tokens || 0) / 16000) * 100));
        const statusColor =
          ag.status === 'MOVING'
            ? '#06b6d4'
            : ag.status === 'WORKING'
              ? '#eab308'
              : ag.status === 'WAITING_APPROVAL'
                ? '#f97316'
                : '#4ade80';

        return (
          <div
            key={id}
            onClick={() => onSelectAgent(id)}
            style={{
              background: '#0b1120',
              border: isSelected ? '1.5px solid #38bdf8' : '1px solid #1e293b',
              borderRadius: '10px',
              padding: '14px',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 800, fontSize: '13px', color: meta?.color || '#f8fafc' }}>
                {meta?.name || id}
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: statusColor,
                  border: `1px solid ${statusColor}`,
                  padding: '2px 6px',
                  borderRadius: '4px',
                }}
              >
                {ag.status}
              </span>
            </div>

            <div style={{ fontSize: '11px', color: '#94a3b8' }}>
              {ag.zone}
              {ag.status === 'MOVING' && ag.target_zone ? ` → ${ag.target_zone}` : ''}
            </div>

            <div style={{ fontSize: '12px', color: '#e2e8f0', minHeight: '32px' }}>
              {ag.current_task}
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', fontSize: '10px' }}>
              <span
                style={{
                  background: '#1e293b',
                  color: '#fbbf24',
                  padding: '2px 6px',
                  borderRadius: '4px',
                }}
              >
                {ag.current_model}
              </span>
              <span
                style={{
                  background: '#1e293b',
                  color: '#38bdf8',
                  padding: '2px 6px',
                  borderRadius: '4px',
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
              <div style={{ height: '4px', background: '#1e293b', borderRadius: '4px', overflow: 'hidden' }}>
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
        background: '#0b1120',
        border: '1px solid #1e293b',
        borderRadius: '10px',
        padding: '12px 14px',
        flex: 1,
        minHeight: '150px',
      }}
    >
      <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 700, marginBottom: '8px' }}>
        NHẬT KÝ HOẠT ĐỘNG TRỰC TIẾP
      </div>
      <div
        style={{
          fontFamily: 'monospace',
          fontSize: '11px',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          color: '#cbd5e1',
        }}
      >
        {logs.slice(-10).map((log, i) => (
          <div key={i}>
            <span style={{ color: '#38bdf8' }}>›</span> {log}
          </div>
        ))}
      </div>
    </div>
  </div>
);
