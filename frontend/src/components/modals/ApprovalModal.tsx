// src/components/modals/ApprovalModal.tsx
import React, { useEffect, useState } from 'react';

interface Props {
  pendingApproval: any;
  initialContent: string;
  onApprove: (editedContent: string) => void;
}

export const ApprovalModal: React.FC<Props> = ({ pendingApproval, initialContent, onApprove }) => {
  const [content, setContent] = useState(initialContent);
  useEffect(() => setContent(initialContent), [initialContent]);

  return (
    <div style={{
      position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
      width: '480px', background: '#0b1120', border: '2px solid #f59e0b',
      borderRadius: '12px', padding: '18px', boxShadow: '0 25px 60px rgba(0,0,0,0.85)', zIndex: 40
    }}>
      <h3 style={{ fontSize: '15px', color: '#fbbf24', marginBottom: '6px' }}>⏸️ Cổng Kiểm Duyệt Ngữ Cảnh</h3>
      <p style={{ fontSize: '12px', color: '#cbd5e1', marginBottom: '10px' }}>{pendingApproval.message}</p>
      <textarea
        rows={6}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        style={{
          width: '100%', background: '#111827', color: '#f8fafc', border: '1px solid #334155',
          borderRadius: '8px', padding: '10px', fontSize: '12px', fontFamily: 'monospace'
        }}
      />
      <button
        onClick={() => onApprove(content)}
        style={{
          marginTop: '12px', width: '100%', padding: '10px', background: '#22c55e',
          color: '#052e16', fontWeight: 800, border: 'none', borderRadius: '8px', cursor: 'pointer'
        }}
      >✓ Phê duyệt & Cho phép Dev Studio chạy tiếp</button>
    </div>
  );
};