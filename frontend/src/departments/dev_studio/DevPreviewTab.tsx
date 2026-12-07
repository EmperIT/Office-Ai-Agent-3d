import React, { useState } from 'react';

interface Props {
  indexHtml: string;
  onDownloadHtml: (filename: string, content: string, mime?: string) => void;
}

export const DevPreviewTab: React.FC<Props> = ({ indexHtml, onDownloadHtml }) => {
  const [webViewport, setWebViewport] = useState<'desktop' | 'mobile'>('desktop');

  if (!indexHtml) {
    return (
      <div style={{ fontSize: '13px', color: '#64748b' }}>
        Dự án này không có mã nguồn web (index.html).
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', height: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: '#111827',
          border: '1px solid #1e293b',
          borderRadius: '10px',
          padding: '10px 14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#4ade80' }}>
            🌐 Xem trước trực tiếp index.html
          </span>
          <button
            onClick={() => setWebViewport('desktop')}
            style={{
              background: webViewport === 'desktop' ? '#1e293b' : 'transparent',
              border: '1px solid #334155',
              color: webViewport === 'desktop' ? '#38bdf8' : '#94a3b8',
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            🖥️ Desktop
          </button>
          <button
            onClick={() => setWebViewport('mobile')}
            style={{
              background: webViewport === 'mobile' ? '#1e293b' : 'transparent',
              border: '1px solid #334155',
              color: webViewport === 'mobile' ? '#38bdf8' : '#94a3b8',
              padding: '3px 8px',
              borderRadius: '5px',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            📱 Mobile
          </button>
        </div>

        <button
          onClick={() => onDownloadHtml('index.html', indexHtml, 'text/html;charset=utf-8')}
          style={{
            background: 'rgba(34, 197, 94, 0.16)',
            border: '1px solid #22c55e',
            color: '#4ade80',
            padding: '6px 12px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ⬇ Tải file index.html
        </button>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: '420px',
          display: 'flex',
          justifyContent: 'center',
          background: '#050811',
          border: '1px solid #1e293b',
          borderRadius: '10px',
          overflow: 'hidden',
        }}
      >
        <iframe
          title="Live Web Preview"
          srcDoc={indexHtml}
          sandbox="allow-scripts"
          style={{
            width: webViewport === 'mobile' ? '390px' : '100%',
            height: '100%',
            border: 'none',
            background: '#ffffff',
            transition: 'width 0.2s ease',
          }}
        />
      </div>
    </div>
  );
};
