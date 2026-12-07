import React from 'react';
import { type AgentState, AGENT_META } from '../../types/office';

interface Props {
  agents: Record<string, AgentState>;
  selectedAgent: string | null;
  onSelectAgent: (id: string) => void;
}

export const AgentSidebar: React.FC<Props> = ({ agents, selectedAgent, onSelectAgent }) => {
  const working = Object.entries(agents).filter(([_, a]) => a.status === 'WORKING' || a.status === 'WAITING_APPROVAL');
  const idle = Object.entries(agents).filter(([_, a]) => a.status === 'IDLE');

  return (
    <aside style={{
      width: '270px', background: '#0b1120', borderRight: '1px solid #1e293b',
      padding: '12px', display: 'flex', flexDirection: 'column', gap: '14px', overflowY: 'auto', zIndex: 15
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8', fontWeight: 700 }}>
        <span>ĐỘI NGŨ</span>
        <span>{working.length} đang làm / {Object.keys(agents).length}</span>
      </div>

      {working.length > 0 && (
        <div>
          <div style={{ fontSize: '10px', color: '#facc15', fontWeight: 700, marginBottom: '6px' }}>
            ● ĐANG LÀM VIỆC ({working.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {working.map(([id, ag]) => (
              <div key={id} onClick={() => onSelectAgent(id)} style={{
                background: 'rgba(234, 179, 8, 0.08)',
                border: selectedAgent === id ? '1.5px solid #38bdf8' : '1px solid #ca8a04',
                borderRadius: '8px', padding: '10px', cursor: 'pointer'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#fef08a' }}>● {AGENT_META[id]?.name}</span>
                  <span style={{ fontSize: '9px', background: '#854d0e', color: '#fef08a', padding: '2px 5px', borderRadius: '4px', fontWeight: 700 }}>
                    {ag.status === 'WAITING_APPROVAL' ? 'CHỜ DUYỆT' : 'ĐANG LÀM'}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '4px' }}>{ag.current_task}</div>
                <div style={{ fontSize: '10px', color: '#64748b', marginTop: '4px' }}>Model: {ag.current_model} • {ag.context_tokens} tok</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700, marginBottom: '6px' }}>CÒN LẠI ({idle.length})</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {idle.map(([id, ag]) => (
            <div key={id} onClick={() => onSelectAgent(id)} style={{
              background: '#111827',
              border: selectedAgent === id ? '1.5px solid #38bdf8' : '1px solid #1e293b',
              borderRadius: '8px', padding: '10px', cursor: 'pointer'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: AGENT_META[id]?.color }}>● {AGENT_META[id]?.name}</span>
                <span style={{ fontSize: '9px', background: '#1e293b', color: '#94a3b8', padding: '2px 5px', borderRadius: '4px' }}>RẢNH</span>
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>{AGENT_META[id]?.role}</div>
              <div style={{ fontSize: '10px', color: '#475569', marginTop: '4px' }}>Model: {ag.current_model}</div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};