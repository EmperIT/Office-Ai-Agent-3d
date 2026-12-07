import React, { useState } from 'react';
import { useOfficeSocket } from './hooks/useOfficeSocket';
import { TopHeader } from './components/layout/TopHeader';
import { AgentSidebar } from './components/layout/AgentSidebar';
import { CommandBar } from './components/layout/CommandBar';
import { OfficeScene } from './components/scene3d/OfficeScene';
import { XRayPanel } from './components/modals/XRayPanel';
import { ApprovalModal } from './components/modals/ApprovalModal';

export default function App() {
  const [prompt, setPrompt] = useState('Phân tích xu hướng AI Agent 2026, viết kịch bản video 60s và tạo landing page');
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);

  const {
    connected, agents, artifacts, totalTokens, costUsd,
    tasksCompleted, pendingApproval, logs, startMission, approveAndResume
  } = useOfficeSocket('ws://localhost:8000/ws/office/room_1');

  const workingCount = Object.values(agents).filter((a) => a.status === 'WORKING' || a.status === 'WAITING_APPROVAL').length;

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column', background: '#070b14' }}>
      <TopHeader
        connected={connected}
        workingCount={workingCount}
        tasksCompleted={tasksCompleted}
        totalTokens={totalTokens}
        costUsd={costUsd}
        onRunDefault={() => startMission(prompt)}
      />

      <div style={{ flex: 1, display: 'flex', position: 'relative', overflow: 'hidden' }}>
        <AgentSidebar agents={agents} selectedAgent={selectedAgent} onSelectAgent={setSelectedAgent} />

        <main style={{ flex: 1, position: 'relative' }}>
          <OfficeScene
            agents={agents}
            logs={logs}
            totalTokens={totalTokens}
            selectedAgent={selectedAgent}
            onSelectAgent={setSelectedAgent}
          />

          {selectedAgent && agents[selectedAgent] && (
            <XRayPanel agentId={selectedAgent} data={agents[selectedAgent]} onClose={() => setSelectedAgent(null)} availableModels={[]} artifacts={undefined} onChangeModel={function (agentId: string, newModel: string): void {
              throw new Error('Function not implemented.');
            } } />
          )}

          {pendingApproval && (
            <ApprovalModal
              pendingApproval={pendingApproval}
              initialContent={artifacts['storyboard.json'] || ''}
              onApprove={(edited) => approveAndResume({ ...artifacts, 'storyboard.json': edited })}
            />
          )}

          <CommandBar prompt={prompt} connected={connected} onChange={setPrompt} onSubmit={() => startMission(prompt)} />
        </main>
      </div>
    </div>
  );
}