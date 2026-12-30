import { NextRequest } from 'next/server';
import { getAgentState } from '../handler';

export async function getAgentStatus(req: NextRequest) {
  return getAgentState(req);
}
