export type AppMode = 'sandbox' | 'learning' | 'troubleshooting';

export type LabCheck =
  | {
      check: 'interfaceIPv4';
      device: string;
      port: string;
      address: string;
      prefix: number;
    }
  | {
      check: 'interfaceUp';
      device: string;
      port: string;
    }
  | {
      check: 'linkPresent';
      link: {
        id: string;
        a: { device: string; port: string };
        b: { device: string; port: string };
      };
    }
  | {
      check: 'gateway';
      device: string;
      address: string;
    }
  | {
      check: 'routePresent';
      device: string;
      network: string;
      prefix: number;
      via: string;
    }
  | {
      check: 'ping';
      source: string;
      destination: string;
      success: boolean;
    }
  | {
      check: 'coldArpExchange';
      source: string;
      destination: string;
    };

export interface LabDefinition {
  id: string;
  mode: 'learning' | 'troubleshooting';
  base: 'A' | 'B' | 'C';
  title: string;
  objectives: string[];
  hints: string[];
  checks: LabCheck[];
  explanation: string;
}

export interface LabCheckResult {
  index: number;
  label: string;
  pass: boolean;
  detail: string;
}

export interface LabGradeReport {
  labId: string;
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  results: LabCheckResult[];
}

export interface LabProgressRecord {
  labId: string;
  completed: boolean;
  completedAt: number;
  passedChecks: number;
  totalChecks: number;
}
