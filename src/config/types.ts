export interface HostDefinition {
  id: string;
  hostname: string;
  enabledByDefault: boolean;
}

export interface HealthCheckConfig {
  mode: 'reachability';
  timeoutMs: number;
  successTtlSeconds: number;
  failureTtlSeconds: number;
}

export interface ProviderDefinition {
  id: string;
  name: string;
  enabledByDefault: boolean;
  sourceDomains: string[];
  hosts: HostDefinition[];
  healthCheck: HealthCheckConfig;
}

export interface ProviderConfig {
  version: number;
  providers: ProviderDefinition[];
}

export interface ConfigIssue {
  path: string;
  message: string;
}

export interface ConfigParseResult {
  config: ProviderConfig | null;
  issues: ConfigIssue[];
}
