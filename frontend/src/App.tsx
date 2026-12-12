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
    isSyncingCapCut,
    isDiscussing,
    imagesRefreshTick,
    agentScreens,
    clearNewArtifacts,
    generateMissionImages,
    generateMissionVoice,
    renderMissionVideo,
    syncToCapCut,
    updateCapCutProject,
    approveCapCutFinal,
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
    dispatchMode,
    setDispatchMode,
    devTasks,
    updateDevTaskStatus,
    saveStyleKit,
    voices,
    pendingApproval,
    logs,
    availableModels,
    startMission,
    discussDispatch,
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
        onRunDefault={() => startMission(prompt)}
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
                      `[Hàng đợi Tầng 2] Hiện có ${devTasks.length} nhiệm vụ được Tổng Điều Phối gửi lên.`,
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
              devTasks={devTasks}
              onUpdateDevTaskStatus={updateDevTaskStatus}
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

          {pendingApproval && (
            <ApprovalModal
              key={`${missionId}-${approvalArtifactKey}-${approvalInitialContent.length}`}
              pendingApproval={pendingApproval}
              initialContent={approvalInitialContent}
              planContent={artifacts['project_plan.json']}
              voices={voices}
              isDiscussing={isDiscussing}
              onDiscussDispatch={discussDispatch}
              onApprove={(edited, ttsVoice, targetFloors) => {
                approveAndResume(
                  { ...artifacts, [approvalArtifactKey]: edited },
                  ttsVoice,
                  targetFloors
                );
                if (
                  pendingApproval.gate_type === 'DISPATCH' &&
                  targetFloors?.includes('dev_floor') &&
                  !targetFloors.includes('video_floor')
                ) {
                  handleFloorChange('dev');
                }
              }}
            />
          )}

          <CommandBar
            prompt={prompt}
            connected={connected}
            styleKits={styleKits}
            selectedStyleKitId={selectedStyleKitId}
            controlMode={controlMode}
            dispatchMode={dispatchMode}
            voices={voices}
            onSelectStyleKit={setSelectedStyleKitId}
            onChangeControlMode={setControlMode}
            onChangeDispatchMode={setDispatchMode}
            onSaveStyleKit={saveStyleKit}
            onChange={setPrompt}
            onSubmit={() => startMission(prompt)}
          />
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
        isSyncingCapCut={isSyncingCapCut}
        imagesRefreshTick={imagesRefreshTick}
        onGenerateImages={generateMissionImages}
        onGenerateVoice={generateMissionVoice}
        onRenderVideo={renderMissionVideo}
        onSyncToCapCut={syncToCapCut}
        onUpdateCapCut={updateCapCutProject}
        onApproveCapCutFinal={approveCapCutFinal}
        onPatchArtifact={patchAgentArtifact}
      />
    </div>
  );
}
