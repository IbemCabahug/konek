import type { SaveFile } from '../engine';

export type AppMode = 'sandbox' | 'learning' | 'troubleshooting';

export type BaseTopologyKey =
  | 'A'
  | 'B'
  | 'C'
  | 'VLAN_ISO'
  | 'ROAS'
  | 'STP_RING'
  | 'SVC_DHCP'
  | 'SVC_WEB'
  | 'WIFI_LAN'
  | 'OSPF_TRI'
  | 'FW_ACL'
  | 'NAT_EDGE'
  | 'IPV6_DUAL'
  | 'PORT_SEC'
  | 'TS_OSPF_ACL'
  | 'TS_EDGE'
  | 'DIRECT_PAIR'
  | 'OSI_PATH'
  | 'PACKET_TICKET'
  | 'SUBNET_LAB'
  | 'CLI_INTRO'
  | 'SOHO_HYBRID'
  | 'BRANCH_CAP'
  | 'L3_SVI';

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
    }
  | {
      check: 'switchPortVlan';
      device: string;
      port: string;
      mode: 'access' | 'trunk';
      accessVlan?: number;
      allowedVlan?: number;
    }
  | {
      check: 'subinterface';
      device: string;
      port: string;
      vlanId: number;
      address: string;
      prefix: number;
    }
  | {
      check: 'tracerouteHops';
      source: string;
      destination: string;
      expectedHops: string[];
    }
  | {
      check: 'stpRoot';
      device: string;
    }
  | {
      check: 'stpConverged';
      blockedMin: number;
    }
  | {
      check: 'dhcpEnabled';
      device: string;
    }
  | {
      check: 'ipInRange';
      device: string;
      port: string;
      start: string;
      end: string;
      prefix: number;
      leaseFrom?: string;
    }
  | {
      check: 'dnsResolve';
      source: string;
      hostname: string;
      expectedIp: string;
      fallbackHostname?: string;
    }
  | {
      check: 'httpGetCheck';
      source: string;
      url: string;
      expectedStatus: number;
      fallbackHostname?: string;
    }
  | {
      check: 'wifiAssociated';
      client: string;
      ap: string;
      ssid: string;
      security?: 'open' | 'wpa2';
    }
  | {
      check: 'dynamicRoute';
      device: string;
      protocol: 'rip' | 'ospf';
      network: string;
      prefix: number;
    }
  | {
      check: 'ospfNeighbors';
      device: string;
      minCount: number;
    }
  | {
      check: 'ospfFailover';
      router: string;
      source: string;
      destination: string;
    }
  | {
      check: 'aclRulePresent';
      device: string;
      verdict: 'accept' | 'drop';
      proto?: 'icmp' | 'tcp' | 'udp';
    }
  | {
      check: 'natEnabled';
      device: string;
      outIface: string;
      source?: string;
      destination?: string;
      url?: string;
      expectedTranslatedIp?: string;
    }
  | {
      check: 'vlanIsolation';
      source: string;
      target: string;
      switchDevice: string;
      targetPort: string;
      sharedVlan: number;
      expectedTargetVlan: number;
    }
  | {
      check: 'ipv6RoutingEnabled';
      device: string;
    }
  | {
      check: 'ping6';
      source: string;
      destination: string;
      success: boolean;
    }
  | {
      check: 'ndpExchange';
      source: string;
      destination: string;
    }
  | {
      check: 'portSecurity';
      device: string;
      port: string;
      maxMacs?: number;
      violation?: 'restrict' | 'shutdown';
      requireViolation?: boolean;
      authorized?: string;
    }
  | {
      check: 'l3RoutingEnabled';
      device: string;
    }
  | {
      check: 'sviIPv4';
      device: string;
      vlanId: number;
      address: string;
      prefix: number;
    };

export interface LabDefinition {
  id: string;
  mode: 'learning' | 'troubleshooting';
  base: BaseTopologyKey | 'CUSTOM';
  title: string;
  objectives: string[];
  hints: string[];
  checks: LabCheck[];
  explanation: string;
  isCustom?: boolean;
  customSave?: SaveFile;
  seed?: number;
}

export interface CustomLabFile {
  schema: 'konek-lab';
  schemaVersion: 1;
  id: string;
  mode: 'learning' | 'troubleshooting';
  title: string;
  objectives: string[];
  hints: string[];
  explanation: string;
  checks: LabCheck[];
  project: SaveFile;
}

export interface LabCheckResult {
  index: number;
  label: string;
  pass: boolean;
  detail: string;
  invalidRef?: boolean;
  evidence?: string[];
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
