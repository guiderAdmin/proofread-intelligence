export type Permission = 
  | 'proofreader:view'
  | 'proofreader:edit'
  | 'answer-key:view'
  | 'answer-key:edit'
  | 'agentic-bot:chat'
  | 'chapter-context:edit'
  | 'settings:manage';

export function hasPermission(userPermissions: Permission[], required: Permission): boolean {
  return userPermissions.includes(required);
}

