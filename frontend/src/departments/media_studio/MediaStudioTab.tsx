import React from 'react';

export interface TimelineScene {
  scene_number: number;
  duration_sec: number;
  start_srt: string;
  end_srt: string;
  visual_prompt: string;
  voiceover_vi: string;
  image_file?: string;
}

interface Props {
  selectedId: string;
  timelineScenes: TimelineScene[];
  missionFiles?: string[];
  subtitlesSrt: string;
  manifestJson: string;
  hasCleanImages: boolean;
  isGeneratingImages: boolean;
  imagesRefreshTick: number;
  patchingScene: number | null;
  copiedKey: string | null;
  onGenerateImages: (missionId: string) => void;
  onPatchScene: (sceneNumber: number) => void;
  onCopyPrompt: (key: string, text: string) => void;
  onDownloadText: (filename: string, content: string, mime?: string) => void;
}

export const MediaStudioTab: React.FC<Props> = ({
  selectedId,
  timelineScenes,
  missionFiles,
  subtitlesSrt,
  manifestJson,
  hasCleanImages,
  isGeneratingImages,
  imagesRefreshTick,
  patchingScene,
  copiedKey,
  onGenerateImages,
  onPatchScene,
  onCopyPrompt,
  onDownloadText,
}) => {
  if (timelineScenes.length === 0) {
    return (
      <div style={{ fontSize: '13px', color: '#64748b' }}>
        Dự án này chưa có kịch bản video hoặc gói CapCut.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          background: '#111827',
          border: '1px solid #1e293b',
          borderRadius: '10px',
          padding: '12px 14px',
        }}
      >
        <div style={{ fontSize: '13px', color: '#e2e8f0', fontWeight: 700 }}>
          🎞️ {timelineScenes.length} phân cảnh • Tổng{' '}
          {timelineScenes.reduce((sum, s) => sum + s.duration_sec, 0)}s
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            onClick={() => onGenerateImages(selectedId)}
            disabled={isGeneratingImages}
            style={{
              background: isGeneratingImages
                ? 'rgba(244, 114, 182, 0.08)'
                : 'rgba(244, 114, 182, 0.2)',
              border: '1px solid #f472b6',
              color: '#fbcfe8',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: isGeneratingImages ? 'wait' : 'pointer',
            }}
          >
            {isGeneratingImages
              ? '⏳ Họa sĩ AI đang vẽ...'
              : hasCleanImages
                ? '🔄 Vẽ lại ảnh'
                : '🎨 Yêu cầu Họa sĩ AI vẽ ảnh các cảnh'}
          </button>
          {subtitlesSrt && (
            <button
              onClick={() => onDownloadText('subtitles.srt', subtitlesSrt)}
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
              ⬇ Tải subtitles.srt
            </button>
          )}
          {manifestJson && (
            <button
              onClick={() =>
                onDownloadText(
                  'capcut_package_manifest.json',
                  manifestJson,
                  'application/json;charset=utf-8'
                )
              }
              style={{
                background: 'rgba(192, 132, 252, 0.15)',
                border: '1px solid #c084fc',
                color: '#e9d5ff',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ⬇ Tải CapCut Manifest
            </button>
          )}
        </div>
      </div>

      {timelineScenes.map((scene, idx) => {
        const copyKey = `${selectedId}-${scene.scene_number}-${idx}`;
        const isCopied = copiedKey === copyKey;
        const fallbackCleanName = `scene_${scene.scene_number}_clean.png`;
        const cleanImgName =
          scene.image_file ||
          (missionFiles?.includes(fallbackCleanName) ? fallbackCleanName : undefined);
        const imgUrl =
          cleanImgName && selectedId
            ? `http://localhost:8000/api/missions/${encodeURIComponent(selectedId)}/files/${encodeURIComponent(cleanImgName)}?t=${imagesRefreshTick}`
            : undefined;

        return (
          <div
            key={copyKey}
            style={{
              background: '#111827',
              border: '1px solid #334155',
              borderRadius: '10px',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    background: 'rgba(192, 132, 252, 0.18)',
                    color: '#e9d5ff',
                    padding: '3px 9px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 800,
                  }}
                >
                  Cảnh #{scene.scene_number}
                </span>
                <span
                  style={{
                    fontFamily: 'monospace',
                    fontSize: '12px',
                    color: '#38bdf8',
                    background: '#0b1120',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid #1e293b',
                  }}
                >
                  ⏱ {scene.start_srt} ➔ {scene.end_srt} ({scene.duration_sec}s)
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  onClick={() => onPatchScene(scene.scene_number)}
                  disabled={patchingScene === scene.scene_number || isGeneratingImages}
                  style={{
                    background:
                      patchingScene === scene.scene_number
                        ? 'rgba(56, 189, 248, 0.08)'
                        : 'rgba(56, 189, 248, 0.16)',
                    border: '1px solid #38bdf8',
                    color: '#7dd3fc',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor:
                      patchingScene === scene.scene_number || isGeneratingImages
                        ? 'wait'
                        : 'pointer',
                  }}
                >
                  {patchingScene === scene.scene_number
                    ? '⏳ Đang vẽ...'
                    : imgUrl
                      ? '🔄 Vẽ lại cảnh này'
                      : '🎨 Vẽ cảnh này'}
                </button>
                {imgUrl && cleanImgName && (
                  <a
                    href={imgUrl}
                    download={cleanImgName}
                    style={{
                      background: 'rgba(244, 114, 182, 0.15)',
                      border: '1px solid #f472b6',
                      color: '#fbcfe8',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    ⬇ Tải ảnh sạch
                  </a>
                )}
                <button
                  onClick={() => onCopyPrompt(copyKey, scene.visual_prompt)}
                  style={{
                    background: isCopied ? 'rgba(34, 197, 94, 0.2)' : '#1e293b',
                    border: isCopied ? '1px solid #22c55e' : '1px solid #475569',
                    color: isCopied ? '#4ade80' : '#f8fafc',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {isCopied ? '✓ Đã copy Prompt' : '📋 Copy Visual Prompt'}
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: imgUrl ? '160px 1fr' : '1fr',
                gap: '14px',
                alignItems: 'start',
              }}
            >
              {imgUrl && (
                <div
                  style={{
                    background: '#070b14',
                    border: '1px solid #1e293b',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <img
                    src={imgUrl}
                    alt={`Cảnh ${scene.scene_number}`}
                    style={{
                      width: '100%',
                      maxHeight: '240px',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                    onError={(e) => {
                      (e.currentTarget.parentElement as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div
                    style={{
                      fontSize: '10px',
                      color: '#4ade80',
                      padding: '4px 6px',
                      textAlign: 'center',
                      borderTop: '1px solid #1e293b',
                    }}
                  >
                    ✓ {cleanImgName}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>
                  <div style={{ fontSize: '10px', color: '#4ade80', fontWeight: 700, marginBottom: '3px' }}>
                    LỜI THOẠI (VOICEOVER):
                  </div>
                  <div style={{ fontSize: '13.5px', color: '#f8fafc', lineHeight: 1.5 }}>
                    “{scene.voiceover_vi}”
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 700, marginBottom: '3px' }}>
                    VISUAL PROMPT (AI VIDEO GEN):
                  </div>
                  <div
                    style={{
                      background: '#070b14',
                      border: '1px solid #1e293b',
                      borderRadius: '8px',
                      padding: '8px 10px',
                      fontSize: '12px',
                      color: '#cbd5e1',
                      lineHeight: 1.45,
                    }}
                  >
                    {scene.visual_prompt}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
