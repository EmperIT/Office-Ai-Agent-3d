import React from 'react';
import { type AgentMetadata, type AgentState, AGENT_META } from '../../types/office';

interface Props {
  agents: Record<string, AgentState>;
  selectedAgent: string | null;
  onSelectAgent: (id: string) => void;
  agentMeta?: Record<string, AgentMetadata>;
  sidebarTitle?: string;
}

export const AgentSidebar: React.FC<Props> = ({
  agents,
  selectedAgent,
  onSelectAgent,
  agentMeta = AGENT_META,
  sidebarTitle = 'NHÂN SỰ STUDIO',
}) => {
  const active = Object.entries(agents).filter(([, a]) => a.status !== 'IDLE');
  const idle = Object.entries(agents).filter(([, a]) => a.status === 'IDLE');

  return (
    <aside
      style={{
        width: '264px',
        background: '#ffffff',
        borderRight: '1px solid #e2e8f0',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        overflowY: 'auto',
        zIndex: 15,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '11px',
          color: '#64748b',
          fontWeight: 800,
          letterSpacing: '0.3px',
        }}
      >
        <span>{sidebarTitle}</span>
        <span>
          {active.length} chạy / {Object.keys(agents).length}
        </span>
      </div>

      {active.length > 0 && (
        <div>
          <div style={{ fontSize: '10px', color: '#16a34a', fontWeight: 800, marginBottom: '6px' }}>
            ● ĐANG VẬN HÀNH ({active.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {active.map(([id, ag]) => {
              const isMoving = ag.status === 'MOVING';
              const isWaiting = ag.status === 'WAITING_APPROVAL';
              const badgeLabel = isMoving ? 'BÀN GIAO' : isWaiting ? 'CHỜ DUYỆT' : 'ĐANG LÀM';
              const accent = isMoving ? '#0891b2' : isWaiting ? '#ea580c' : '#16a34a';
              const bg = isMoving ? '#ecfeff' : isWaiting ? '#fff7ed' : '#f0fdf4';

              return (
                <div
                  key={id}
                  onClick={() => onSelectAgent(id)}
                  style={{
                    background: bg,
                    border: selectedAgent === id ? '1.5px solid #2563eb' : `1px solid ${accent}`,
                    borderRadius: '10px',
                    padding: '10px',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                      ● {agentMeta[id]?.name || id}
                    </span>
                    <span
                      style={{
                        fontSize: '9px',
                        background: accent,
                        color: '#ffffff',
                        padding: '2px 6px',
                        borderRadius: '999px',
                        fontWeight: 700,
                      }}
                    >
                      {badgeLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#334155', marginTop: '4px', lineHeight: 1.4 }}>
                    {ag.current_task}
                  </div>
                  <div style={{ fontSize: '10px', color: '#64748b', marginTop: '4px' }}>
                    {ag.current_model} • {ag.context_tokens} tok
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 800, marginBottom: '6px' }}>
          SẴN SÀNG ({idle.length})
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {idle.map(([id, ag]) => (
            <div
              key={id}
              onClick={() => onSelectAgent(id)}
              style={{
                background: selectedAgent === id ? '#eff6ff' : '#f8fafc',
                border: selectedAgent === id ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '10px',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: agentMeta[id]?.color || '#0f172a' }}>
                  ● {agentMeta[id]?.name || id}
                </span>
                <span
                  style={{
                    fontSize: '9px',
                    background: '#e2e8f0',
                    color: '#475569',
                    padding: '2px 6px',
                    borderRadius: '999px',
                    fontWeight: 700,
                  }}
                >
                  SẴN SÀNG
                </span>
              </div>
              <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px', lineHeight: 1.35 }}>
                {agentMeta[id]?.role}
              </div>
              <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '4px' }}>
                {ag.current_model} ({ag.thinking_level})
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
