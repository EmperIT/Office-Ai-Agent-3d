import React from 'react';
import { type AgentState, AGENT_META } from '../../types/office';

interface Props {
  agents: Record<string, AgentState>;
  selectedAgent: string | null;
  onSelectAgent: (id: string) => void;
}

export const AgentSidebar: React.FC<Props> = ({ agents, selectedAgent, onSelectAgent }) => {
  const active = Object.entries(agents).filter(([_, a]) => a.status !== 'IDLE');
  const idle = Object.entries(agents).filter(([_, a]) => a.status === 'IDLE');

  return (
    <aside
      style={{
        width: '270px',
        background: '#0b1120',
        borderRight: '1px solid #1e293b',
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
          color: '#94a3b8',
          fontWeight: 700,
        }}
      >
        <span>ĐỘI NGŨ</span>
        <span>
          {active.length} hoạt động / {Object.keys(agents).length}
        </span>
      </div>

      {active.length > 0 && (
        <div>
          <div style={{ fontSize: '10px', color: '#facc15', fontWeight: 700, marginBottom: '6px' }}>
            ● ĐANG HOẠT ĐỘNG ({active.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {active.map(([id, ag]) => {
              const isMoving = ag.status === 'MOVING';
              const isWaiting = ag.status === 'WAITING_APPROVAL';
              const badgeLabel = isMoving ? 'BÀN GIAO' : isWaiting ? 'CHỜ DUYỆT' : 'ĐANG LÀM';
              const badgeBg = isMoving ? '#0e7490' : isWaiting ? '#9a3412' : '#854d0e';
              const badgeColor = isMoving ? '#cffafe' : '#fef08a';

              return (
                <div
                  key={id}
                  onClick={() => onSelectAgent(id)}
                  style={{
                    background: isMoving ? 'rgba(6, 182, 212, 0.1)' : 'rgba(234, 179, 8, 0.08)',
                    border:
                      selectedAgent === id
                        ? '1.5px solid #38bdf8'
                        : `1px solid ${isMoving ? '#06b6d4' : '#ca8a04'}`,
                    borderRadius: '8px',
                    padding: '10px',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: badgeColor }}>
                      ● {AGENT_META[id]?.name}
                    </span>
                    <span
                      style={{
                        fontSize: '9px',
                        background: badgeBg,
                        color: badgeColor,
                        padding: '2px 5px',
                        borderRadius: '4px',
                        fontWeight: 700,
                      }}
                    >
                      {badgeLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '4px' }}>{ag.current_task}</div>
                  <div style={{ fontSize: '10px', color: '#64748b', marginTop: '4px' }}>
                    {ag.current_model} ({ag.thinking_level}) • {ag.context_tokens} tok
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, marginBottom: '6px' }}>
          CÒN LẠI ({idle.length})
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {idle.map(([id, ag]) => (
            <div
              key={id}
              onClick={() => onSelectAgent(id)}
              style={{
                background: '#111827',
                border: selectedAgent === id ? '1.5px solid #38bdf8' : '1px solid #1e293b',
                borderRadius: '8px',
                padding: '10px',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: AGENT_META[id]?.color }}>
                  ● {AGENT_META[id]?.name}
                </span>
                <span
                  style={{
                    fontSize: '9px',
                    background: '#1e293b',
                    color: '#94a3b8',
                    padding: '2px 5px',
                    borderRadius: '4px',
                  }}
                >
                  RẢNH
                </span>
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                {AGENT_META[id]?.role}
              </div>
              <div style={{ fontSize: '10px', color: '#475569', marginTop: '4px' }}>
                {ag.current_model} ({ag.thinking_level})
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
