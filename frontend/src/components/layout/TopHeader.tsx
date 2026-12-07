import React, { useEffect, useState } from 'react';

interface Props {
  connected: boolean;
  workingCount: number;
  tasksCompleted: number;
  totalTokens: number;
  costUsd: number;
  onRunDefault: () => void;
}

export const TopHeader: React.FC<Props> = ({
  connected, workingCount, tasksCompleted, totalTokens, costUsd, onRunDefault
}) => {
  const [clock, setClock] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date().toLocaleTimeString('vi-VN', { hour12: false })), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header style={{
      height: '52px', background: '#0b1120', borderBottom: '1px solid #1e293b',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 18px', zIndex: 20
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '30px', height: '30px', borderRadius: '8px',
            background: 'linear-gradient(135deg, #6366f1, #ec4899)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '14px'
          }}>HQ</div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.5px' }}>AGENT HQ</div>
            <div style={{ fontSize: '10px', color: '#64748b' }}>Trung tâm điều hành đội ngũ AI</div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '20px', borderLeft: '1px solid #1e293b', paddingLeft: '20px', fontSize: '11px' }}>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px' }}>TRẠNG THÁI</div>
            <div style={{ color: connected ? '#22c55e' : '#ef4444', fontWeight: 700 }}>
              {connected ? '● Trực tuyến' : '○ Mất kết nối'}
            </div>
          </div>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px' }}>ĐANG LÀM</div>
            <div style={{ color: '#facc15', fontWeight: 800, fontSize: '13px' }}>{workingCount}</div>
          </div>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px' }}>HOÀN THÀNH</div>
            <div style={{ color: '#4ade80', fontWeight: 800, fontSize: '13px' }}>{tasksCompleted}</div>
          </div>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px' }}>TỔNG TOKEN</div>
            <div style={{ color: '#38bdf8', fontWeight: 800, fontSize: '13px' }}>{totalTokens.toLocaleString()}</div>
          </div>
          <div>
            <div style={{ color: '#64748b', fontSize: '9px' }}>CHI PHÍ</div>
            <div style={{ color: '#f472b6', fontWeight: 800, fontSize: '13px' }}>${costUsd}</div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <button onClick={onRunDefault} style={{
          background: 'rgba(34, 197, 94, 0.15)', border: '1px solid #22c55e', color: '#4ade80',
          padding: '5px 12px', borderRadius: '6px', fontSize: '11px', fontWeight: 700, cursor: 'pointer'
        }}>
          ▶ Chạy quy trình
        </button>
        <span style={{ fontFamily: 'monospace', fontSize: '14px', color: '#38bdf8', fontWeight: 700 }}>{clock}</span>
      </div>
    </header>
  );
};