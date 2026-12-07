import { useState } from 'react';
import { useOfficeSocket } from './hooks/useOfficeSocket';
import { TopHeader } from './components/layout/TopHeader';
import { AgentSidebar } from './components/layout/AgentSidebar';
import { CommandBar } from './components/layout/CommandBar';
import { LiteOfficeView } from './components/layout/LiteOfficeView';
import { OfficeScene } from './components/scene3d/OfficeScene';
import { XRayPanel } from './components/modals/XRayPanel';
import { ApprovalModal } from './components/modals/ApprovalModal';
import { ArtifactsDrawer } from './components/modals/ArtifactsDrawer';

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [isLiteMode, setIsLiteMode] = useState(false);
  const [isArtifactsOpen, setIsArtifactsOpen] = useState(false);

  const {
    connected,
    missionId,
    hasNewArtifacts,
    isGeneratingImages,
    imagesRefreshTick,
    agentScreens,
    clearNewArtifacts,
    generateMissionImages,
    patchAgentArtifact,
    agents,
    artifacts,
    pipeline,
    totalTokens,
    costUsd,
    tasksCompleted,
    ledger,
    pendingApproval,
    logs,
    availableModels,
    startMission,
    approveAndResume,
    updateAgentConfig,
  } = useOfficeSocket('ws://localhost:8000/ws/office/room_1');

  const workingCount = Object.values(agents).filter((a) => a.status !== 'IDLE').length;

  const handleOpenArtifacts = () => {
    clearNewArtifacts();
    setIsArtifactsOpen(true);
  };

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: '#070b14',
      }}
    >
      <TopHeader
        connected={connected}
        workingCount={workingCount}
        tasksCompleted={tasksCompleted}
        totalTokens={totalTokens}
        costUsd={costUsd}
        ledger={ledger}
        hasNewArtifacts={hasNewArtifacts}
        onOpenArtifacts={handleOpenArtifacts}
        isLiteMode={isLiteMode}
        onToggleLiteMode={() => setIsLiteMode((prev) => !prev)}
        onRunDefault={() => startMission(prompt)}
      />

      <div style={{ flex: 1, display: 'flex', position: 'relative', overflow: 'hidden' }}>
        <AgentSidebar
          agents={agents}
          selectedAgent={selectedAgent}
          onSelectAgent={setSelectedAgent}
        />

        <main style={{ flex: 1, position: 'relative' }}>
          {isLiteMode ? (
            <LiteOfficeView
              agents={agents}
              logs={logs}
              pipeline={pipeline}
              selectedAgent={selectedAgent}
              onSelectAgent={(id) => setSelectedAgent(id)}
            />
          ) : (
            <OfficeScene
              agents={agents}
              pipeline={pipeline}
              totalTokens={totalTokens}
              costUsd={costUsd}
              logs={logs}
              selectedAgent={selectedAgent}
              onSelectAgent={setSelectedAgent}
            />
          )}

          {selectedAgent && agents[selectedAgent] && (
            <XRayPanel
              agentId={selectedAgent}
              missionId={missionId}
              data={agents[selectedAgent]}
              screen={agentScreens[selectedAgent]}
              availableModels={availableModels}
              artifacts={artifacts}
              onUpdateConfig={updateAgentConfig}
              onPatchArtifact={patchAgentArtifact}
              onClose={() => setSelectedAgent(null)}
            />
          )}

          {pendingApproval && (
            <ApprovalModal
              pendingApproval={pendingApproval}
              initialContent={artifacts['storyboard.json'] || ''}
              onApprove={(edited) =>
                approveAndResume({ ...artifacts, 'storyboard.json': edited })
              }
            />
          )}

          <CommandBar
            prompt={prompt}
            connected={connected}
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
        isGeneratingImages={isGeneratingImages}
        imagesRefreshTick={imagesRefreshTick}
        onGenerateImages={generateMissionImages}
        onPatchArtifact={patchAgentArtifact}
      />
    </div>
  );
}
