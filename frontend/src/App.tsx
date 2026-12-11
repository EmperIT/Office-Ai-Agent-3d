import { useState } from 'react';
import { useOfficeSocket } from './hooks/useOfficeSocket';
import { type OfficeFloor, TopHeader } from './components/layout/TopHeader';
import { AgentSidebar } from './components/layout/AgentSidebar';
import { CommandBar } from './components/layout/CommandBar';
import { LiteOfficeView } from './components/layout/LiteOfficeView';
import { OfficeScene } from './components/scene3d/OfficeScene';
import { XRayPanel } from './components/modals/XRayPanel';
import { ApprovalModal } from './components/modals/ApprovalModal';
import { ArtifactsDrawer } from './components/modals/ArtifactsDrawer';
import { DevFloorScene } from './departments/dev_studio/DevFloorScene';
import { DEV_AGENT_META, DEV_INITIAL_AGENTS } from './departments/dev_studio/DevFloorConfig';
import { AGENT_META, type AgentState } from './types/office';

export default function App() {
  const [activeFloor, setActiveFloor] = useState<OfficeFloor>('video');
  const [prompt, setPrompt] = useState('');
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [isLiteMode, setIsLiteMode] = useState(false);
  const [isArtifactsOpen, setIsArtifactsOpen] = useState(false);
  const [devAgents, setDevAgents] = useState<Record<string, AgentState>>(DEV_INITIAL_AGENTS);

  const {
    connected,
    missionId,
    hasNewArtifacts,
    isGeneratingImages,
    isGeneratingVoice,
    isRenderingVideo,
    imagesRefreshTick,
    agentScreens,
    clearNewArtifacts,
    generateMissionImages,
    generateMissionVoice,
    renderMissionVideo,
    patchAgentArtifact,
    agents,
    artifacts,
    pipeline,
    totalTokens,
    costUsd,
    qaScore,
    warnings,
    tasksCompleted,
    ledger,
    styleKits,
    selectedStyleKitId,
    setSelectedStyleKitId,
    controlMode,
    setControlMode,
    saveStyleKit,
    voices,
    pendingApproval,
    logs,
    availableModels,
    startMission,
    approveAndResume,
    updateAgentConfig,
  } = useOfficeSocket('ws://localhost:8000/ws/office/room_1');

  const isDevFloor = activeFloor === 'dev';
  const displayedAgents = isDevFloor ? devAgents : agents;
  const displayedMeta = isDevFloor ? DEV_AGENT_META : AGENT_META;
  const workingCount = Object.values(displayedAgents).filter((a) => a.status !== 'IDLE').length;

  const handleFloorChange = (floor: OfficeFloor) => {
    setSelectedAgent(null);
    setActiveFloor(floor);
  };

  const handleOpenArtifacts = () => {
    clearNewArtifacts();
    setIsArtifactsOpen(true);
  };

  const handleDevConfigUpdate = (
    agentId: string,
    patch: { model?: string; thinking_level?: AgentState['thinking_level'] }
  ) => {
    setDevAgents((prev) => {
      const curr = prev[agentId];
      if (!curr) return prev;
      return {
        ...prev,
        [agentId]: {
          ...curr,
          current_model: patch.model || curr.current_model,
          thinking_level: patch.thinking_level || curr.thinking_level,
        },
      };
    });
  };

  const approvalArtifactKey = pendingApproval?.artifact || 'storyboard.json';
  const approvalInitialContent = artifacts[approvalArtifactKey] || '';

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: '#f1f5f9',
      }}
    >
      <TopHeader
        activeFloor={activeFloor}
        onChangeFloor={handleFloorChange}
        connected={connected}
        workingCount={workingCount}
        tasksCompleted={tasksCompleted}
        totalTokens={totalTokens}
        costUsd={costUsd}
        qaScore={qaScore}
        ledger={ledger}
        hasNewArtifacts={hasNewArtifacts}
        onOpenArtifacts={handleOpenArtifacts}
        isLiteMode={isLiteMode}
        onToggleLiteMode={() => setIsLiteMode((prev) => !prev)}
        onRunDefault={() => {
          if (!isDevFloor) startMission(prompt);
        }}
      />

      <div style={{ flex: 1, display: 'flex', position: 'relative', overflow: 'hidden' }}>
        <AgentSidebar
          agents={displayedAgents}
          selectedAgent={selectedAgent}
          onSelectAgent={setSelectedAgent}
          agentMeta={displayedMeta}
          sidebarTitle={isDevFloor ? 'NHÂN SỰ DEV (TẦNG 2)' : 'NHÂN SỰ VIDEO (TẦNG 1)'}
        />

        <main style={{ flex: 1, position: 'relative' }}>
          {isLiteMode ? (
            <LiteOfficeView
              agents={displayedAgents}
              logs={
                isDevFloor
                  ? [
                      '[Tầng 2 - Dev Studio] Khung không gian riêng đã sẵn sàng cho Team Kỹ thuật.',
                      '[Phạm vi] Chỉnh sửa tại frontend/src/departments/dev_studio/ & backend/departments/dev_studio/',
                    ]
                  : logs
              }
              pipeline={isDevFloor ? [] : pipeline}
              selectedAgent={selectedAgent}
              onSelectAgent={(id) => setSelectedAgent(id)}
              agentMeta={displayedMeta}
            />
          ) : isDevFloor ? (
            <DevFloorScene
              agents={devAgents}
              selectedAgent={selectedAgent}
              onSelectAgent={setSelectedAgent}
              isLiteMode={isLiteMode}
              onToggleLiteMode={() => setIsLiteMode((prev) => !prev)}
              onSwitchToVideoFloor={() => handleFloorChange('video')}
            />
          ) : (
            <OfficeScene
              agents={agents}
              pipeline={pipeline}
              controlMode={controlMode}
              totalTokens={totalTokens}
              costUsd={costUsd}
              qaScore={qaScore}
              warningsCount={warnings.length}
              completedMissions={ledger.total_missions_completed}
              logs={logs}
              selectedAgent={selectedAgent}
              onSelectAgent={setSelectedAgent}
              isLiteMode={isLiteMode}
              onToggleLiteMode={() => setIsLiteMode((prev) => !prev)}
            />
          )}

          {selectedAgent && displayedAgents[selectedAgent] && (
            <XRayPanel
              agentId={selectedAgent}
              missionId={isDevFloor ? '' : missionId}
              data={displayedAgents[selectedAgent]}
              screen={isDevFloor ? undefined : agentScreens[selectedAgent]}
              availableModels={availableModels}
              artifacts={isDevFloor ? {} : artifacts}
              agentMeta={displayedMeta}
              onUpdateConfig={isDevFloor ? handleDevConfigUpdate : updateAgentConfig}
              onPatchArtifact={patchAgentArtifact}
              onClose={() => setSelectedAgent(null)}
            />
          )}

          {!isDevFloor && pendingApproval && (
            <ApprovalModal
              key={`${missionId}-${approvalArtifactKey}-${approvalInitialContent.length}`}
              pendingApproval={pendingApproval}
              initialContent={approvalInitialContent}
              planContent={artifacts['project_plan.json']}
              voices={voices}
              onApprove={(edited, ttsVoice) =>
                approveAndResume({ ...artifacts, [approvalArtifactKey]: edited }, ttsVoice)
              }
            />
          )}

          {isDevFloor ? (
            <div
              style={{
                position: 'absolute',
                bottom: 16,
                left: '50%',
                transform: 'translateX(-50%)',
                width: 'min(860px, 94%)',
                background: 'rgba(255, 255, 255, 0.96)',
                backdropFilter: 'blur(12px)',
                border: '1px solid #a7f3d0',
                borderRadius: '14px',
                padding: '10px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                boxShadow: '0 10px 28px rgba(15, 23, 42, 0.12)',
                zIndex: 20,
              }}
            >
              <div style={{ fontSize: '12.5px', color: '#065f46', fontWeight: 600 }}>
                💻 <strong>Tầng 2 (Dev Studio)</strong> đang ở chế độ Khung chờ bàn giao — Đội Kỹ thuật có toàn quyền tùy biến tại{' '}
                <code>departments/dev_studio/</code>.
              </div>
              <button
                type="button"
                onClick={() => handleFloorChange('video')}
                style={{
                  background: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Về Tầng 1: Xưởng Video
              </button>
            </div>
          ) : (
            <CommandBar
              prompt={prompt}
              connected={connected}
              styleKits={styleKits}
              selectedStyleKitId={selectedStyleKitId}
              controlMode={controlMode}
              voices={voices}
              onSelectStyleKit={setSelectedStyleKitId}
              onChangeControlMode={setControlMode}
              onSaveStyleKit={saveStyleKit}
              onChange={setPrompt}
              onSubmit={() => startMission(prompt)}
            />
          )}
        </main>
      </div>

      <ArtifactsDrawer
        isOpen={isArtifactsOpen}
        onClose={() => setIsArtifactsOpen(false)}
        liveMissionId={missionId}
        liveArtifacts={artifacts}
        tasksCompleted={tasksCompleted}
        voices={voices}
        isGeneratingImages={isGeneratingImages}
        isGeneratingVoice={isGeneratingVoice}
        isRenderingVideo={isRenderingVideo}
        imagesRefreshTick={imagesRefreshTick}
        onGenerateImages={generateMissionImages}
        onGenerateVoice={generateMissionVoice}
        onRenderVideo={renderMissionVideo}
        onPatchArtifact={patchAgentArtifact}
      />
    </div>
  );
}
