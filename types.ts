
export enum ConversationState {
  IDLE,
  CONNECTING,
  ACTIVE,
  ERROR,
}

export interface TranscriptEntry {
  speaker: 'user' | 'ai';
  text: string;
}
