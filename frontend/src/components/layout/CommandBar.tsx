import React from 'react';

interface Props {
  prompt: string;
  connected: boolean;
  onChange: (val: string) => void;
  onSubmit: () => void;
}

export const CommandBar: React.FC<Props> = ({ prompt, connected, onChange, onSubmit }) => (
  <div style={{
    position: 'absolute', bottom: 18, left: '50%', transform: 'translateX(-50%)',
    width: 'min(740px, 92%)', background: 'rgba(11, 17, 32, 0.92)', backdropFilter: 'blur(12px)',
    border: '1px solid #334155', borderRadius: '12px', padding: '8px 12px',
    display: 'flex', alignItems: 'center', gap: '10px', boxShadow: '0 10px 30px rgba(0,0,0,0.6)', zIndex: 20
  }}>
    <span style={{ color: '#22c55e', fontSize: '12px' }}>●</span>
    <input
      value={prompt}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
      placeholder="Giám đốc giao việc cho đội agent... (Enter để gửi)"
      style={{ flex: 1, background: 'transparent', border: 'none', color: '#f8fafc', fontSize: '13px', outline: 'none' }}
    />
    <span style={{ background: '#1e293b', color: '#94a3b8', fontSize: '11px', padding: '4px 10px', borderRadius: '6px', border: '1px solid #334155' }}>
      Tự động
    </span>
    <button
      onClick={onSubmit}
      disabled={!connected}
      style={{
        background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: 'white',
        border: 'none', borderRadius: '8px', width: '32px', height: '32px',
        fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
      }}
    >↑</button>
  </div>
);