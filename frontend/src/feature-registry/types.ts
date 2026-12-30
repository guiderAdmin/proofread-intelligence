export interface FeatureDefinition {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  requiredPermissions?: string[];
}

export interface FeatureRegistryState {
  features: Record<string, FeatureDefinition>;
}

