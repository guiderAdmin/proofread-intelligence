export async function stopAgent(sessionId: string) {
  return { status: 'stopped', sessionId };
}

