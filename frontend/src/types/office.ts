export type ThinkingLevel = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';

export const THINKING_LEVELS: ThinkingLevel[] = ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'];

export interface UsageLedger {
  all_time_tokens: number;
  all_time_cost_usd: number;
  total_missions_completed: number;
}

export interface MissionSummary {
  mission_id: string;
  prompt: string;
  created_at: string;
  updated_at?: string;
  status: string;
  pipeline: string[];
  total_tokens: number;
  cost_usd: number;
  files: string[];
}

export interface AgentScreenFrame {
  mode: 'IMAGE' | 'TERMINAL';
  content: string;
  updatedAt: number;
}

export interface AgentState {
  zone: string;
  target_zone?: string | null;
  status: 'IDLE' | 'WORKING' | 'MOVING' | 'WAITING_APPROVAL';
  current_model: string;
  thinking_level: ThinkingLevel;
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
  ceo: { name: 'Giám đốc', role: 'Phân rã chỉ thị & định tuyến phòng ban', color: '#f59e0b' },
  trend_hunter: { name: 'NC Xu hướng', role: 'Quét tin tức thị trường & nén insight', color: '#38bdf8' },
  media_director: { name: 'Đạo diễn Video', role: 'Viết kịch bản phân cảnh & xuất CapCut', color: '#c084fc' },
  visual_artist: { name: 'Họa sĩ AI', role: 'Sinh ảnh phân cảnh & hậu kỳ xóa watermark', color: '#f472b6' },
  fullstack_dev: { name: 'Lập trình viên', role: 'Thiết kế kiến trúc & sinh mã nguồn sạch', color: '#4ade80' },
};

export const ZONE_COORDS: Record<string, [number, number, number]> = {
  CEO_OFFICE: [-5.5, 0, -1.8],
  RND_LAB: [-1.8, 0, -1.8],
  MEDIA_STUDIO: [-3.5, 0, 2.2],
  DEV_STUDIO: [3.2, 0, -1.8],
};
