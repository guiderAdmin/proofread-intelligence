import { NextRequest } from 'next/server';
import { postAgentMessage } from '../handler';

export async function executeAgent(req: NextRequest) {
  return postAgentMessage(req);
}
