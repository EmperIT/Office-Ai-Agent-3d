export interface AgentState {
  zone: string;
  status: 'IDLE' | 'WORKING' | 'MOVING' | 'WAITING_APPROVAL';
  current_model: string;
  context_tokens: number;
  current_task: string;
  active_artifacts: string[];
}

export interface AgentMetadata {
  name: string;
  role: string;
  color: string;
}

export const AGENT_META: Record<string, AgentMetadata> = {
  ceo: { name: 'Giám đốc', role: 'Phân rã chỉ thị & điều phối ngân sách token', color: '#f59e0b' },
  trend_hunter: { name: 'NC Xu hướng', role: 'Quét tin tức thị trường & nén insight', color: '#38bdf8' },
  media_director: { name: 'Đạo diễn Video', role: 'Viết kịch bản phân cảnh & prompt AI', color: '#c084fc' },
  fullstack_dev: { name: 'Lập trình viên', role: 'Thiết kế kiến trúc & sinh mã nguồn sạch', color: '#4ade80' },
};

export const ZONE_COORDS: Record<string, [number, number, number]> = {
  CEO_OFFICE: [-5.5, 0, -1.8],
  RND_LAB: [-1.8, 0, -1.8],
  MEDIA_STUDIO: [-3.5, 0, 2.2],
  DEV_STUDIO: [3.2, 0, -1.8],
};