export interface AgentMessage {
  id: string;
  sender: 'user' | 'agent' | 'system';
  text: string;
  timestamp: string;
  pageNumber?: number;
}

export interface AgentState {
  sessionId?: string;
  bookId?: string;
  isProcessing: boolean;
  messages: AgentMessage[];
}

