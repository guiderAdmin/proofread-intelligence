import { FeatureDefinition } from './types';

export const featureRegistry: Record<string, FeatureDefinition> = {
  'proofreader': {
    id: 'proofreader',
    name: 'Proofreader Studio',
    description: 'Interactive canvas, OCR error inspection, and multi-lingual proofreading.',
    enabled: true,
  },
  'book-tagging': {
    id: 'book-tagging',
    name: 'Book Tagging Studio',
    description: 'NCF 2023 Curricular Goals, Competencies, 21st Century Skills, and UN SDG tagging & verification.',
    enabled: true,
  },
  'agent-graph': {
    id: 'agent-graph',
    name: 'Multi-Agent LangGraph Engine',
    description: 'Stateful multi-agent orchestrator with conditional routing, critic self-correction loops, and decision tracing.',
    enabled: true,
  },
  'agentic-bot': {
    id: 'agentic-bot',
    name: 'SAGE Assistant',
    description: 'Sovereign Agentic Guidance Engine for page evidence conversational guidance.',
    enabled: true,
  },
  'answer-key': {
    id: 'answer-key',
    name: 'Answer Key Studio',
    description: 'Automated exercise solver and teacher solution manual generator.',
    enabled: true,
  },
  'chapter-context': {
    id: 'chapter-context',
    name: 'Chapter Context Memory',
    description: 'Dynamic chapter boundary detection and cross-page structural awareness.',
    enabled: true,
  },
  'settings': {
    id: 'settings',
    name: 'System Settings',
    description: 'Model tier selection, API keys, and custom editorial guidelines.',
    enabled: true,
  },
};

export function getFeature(id: string): FeatureDefinition | undefined {
  return featureRegistry[id];
}

export function isFeatureEnabled(id: string): boolean {
  return !!featureRegistry[id]?.enabled;
}

