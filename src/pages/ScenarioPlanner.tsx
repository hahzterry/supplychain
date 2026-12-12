import {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from 'react';

import {
  makeStyles,
  tokens,
  Card,
  Text,
  Button,
  Textarea,
  Badge,
  Input,
  Tab,
  TabList,
  Table,
  TableHeader,
  TableRow,
  TableHeaderCell,
  TableBody,
  TableCell,
} from '@fluentui/react-components';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area,
} from 'recharts';

import { getSessionHeader } from '../App';

import {
  setPendingChatMessage,
  TOOL_START_EVENT,
  TOOL_COMPLETE_EVENT,
} from '../components/CopilotActions';

/* =========================================================
   VIDWMS CONFIGURATION
========================================================= */

const BRAND = {
  primary: '#2563EB',
  secondary: '#1E40AF',
  light: '#DBEAFE',
  success: '#15803D',
  warning: '#D97706',
  danger: '#DC2626',
  neutral: '#64748B',
};

const DOCKPASS_URL = 'https://pass.vidwms.com';

const VIDWMS_URL = 'https://vidwms.com';

/* =========================================================
   TYPES
========================================================= */

type RiskLevel = 'low' | 'moderate' | 'high' | 'critical';

type PlannerTab =
  | 'overview'
  | 'timeline'
  | 'recommendations'
  | 'ai'
  | 'history';

interface DockScenario {
  name: string;
  facility: string;
  totalDoors: number;
  unavailableDoors: number;
  inboundTrailers: number;
  outboundTrailers: number;
  existingBacklog: number;
  serviceMinutes: number;
  availableWorkers: number;
  workersPerDoor: number;
  simulationHours: number;
  detentionFreeMinutes: number;
  detentionHourlyRate: number;
  videoEnabled: boolean;
  dockPassEnabled: boolean;
  videoSavingsMinutes: number;
  verificationSavingsMinutes: number;
}

interface DockTimelineEntry {
  hour: string;
  arrivals: number;
  completed: number;
  backlog: number;
  capacity: number;
}

interface DockMetrics {
  availableDoors: number;
  staffedDoors: number;
  effectiveDoors: number;
  totalTrailers: number;
  effectiveServiceMinutes: number;
  capacity: number;
  completed: number;
  backlog: number;
  utilization: number;
  estimatedWaitMinutes: number;
  detentionExposure: number;
  laborShortage: number;
  risk: RiskLevel;
  timeline: DockTimelineEntry[];
}

interface DockRecommendation {
  id: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  description: string;
}

interface SavedScenario {
  id: string;
  createdAt: string;
  scenario: DockScenario;
  metrics: DockMetrics;
}

interface LegacyHistoryEntry {
  id: string;
  name?: string;
  scenario_type?: string;
  risk_assessment?: string;
  created_at?: string;
}

interface LegacyAIResult {
  scenario_type?: string;
  risk_assessment?: string;
  recommended_actions?: string[];
  projected_impact?: Record<string, number>;
  baseline_kpis?: Record<string, number>;
  kpi_projection?: {
    baseline?: Record<string, number>;
    projected?: Record<string, number>;
    target_breaches?: string[];
  };
}

interface ReportResponse {
  result?: {
    pending_scenario?: LegacyAIResult;
    scenario_progress?: unknown;
  };
}

interface NumericFieldProps {
  label: string;
  value: number;
  minimum?: number;
  maximum?: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}

/* =========================================================
   DEFAULT SCENARIO
========================================================= */

const DEFAULT_SCENARIO: DockScenario = {
  name: 'Standard Dock Operations',
  facility: 'ATL Distribution Center',
  totalDoors: 24,
  unavailableDoors: 2,
  inboundTrailers: 30,
  outboundTrailers: 30,
  existingBacklog: 5,
  serviceMinutes: 60,
  availableWorkers: 36,
  workersPerDoor: 2,
  simulationHours: 4,
  detentionFreeMinutes: 120,
  detentionHourlyRate: 75,
  videoEnabled: false,
  dockPassEnabled: false,
  videoSavingsMinutes: 5,
  verificationSavingsMinutes: 5,
};

const STORAGE_KEY = 'vidwms-dock-scenarios-v1';

/* =========================================================
   DOCK SCENARIO PRESETS
========================================================= */

const SCENARIO_PRESETS: Array<{
  label: string;
  description: string;
  values: Partial<DockScenario>;
}> = [
  {
    label: 'Inbound Surge',
    description: 'Unexpected increase in inbound trailers.',
    values: {
      name: 'Inbound Trailer Surge',
      inboundTrailers: 80,
      outboundTrailers: 30,
      existingBacklog: 10,
      simulationHours: 4,
    },
  },
  {
    label: 'Dock Door Failure',
    description: 'Multiple dock doors become unavailable.',
    values: {
      name: 'Dock Door Failure',
      unavailableDoors: 8,
      inboundTrailers: 40,
      outboundTrailers: 40,
      simulationHours: 4,
    },
  },
  {
    label: 'Labor Shortage',
    description: 'Reduced staffing during a busy shift.',
    values: {
      name: 'Dock Labor Shortage',
      availableWorkers: 18,
      inboundTrailers: 35,
      outboundTrailers: 35,
      existingBacklog: 8,
    },
  },
  {
    label: 'Carrier Delay',
    description: 'Delayed carriers arrive within the same window.',
    values: {
      name: 'Carrier Arrival Congestion',
      inboundTrailers: 65,
      outboundTrailers: 40,
      existingBacklog: 15,
      simulationHours: 3,
    },
  },
  {
    label: 'Peak Season',
    description: 'High-volume warehouse operations.',
    values: {
      name: 'Peak Season Dock Congestion',
      inboundTrailers: 100,
      outboundTrailers: 100,
      existingBacklog: 20,
      simulationHours: 8,
      availableWorkers: 40,
    },
  },
  {
    label: 'VIDWMS Video',
    description: 'Test location-specific video instructions.',
    values: {
      name: 'Video-Assisted Dock Operations',
      videoEnabled: true,
      videoSavingsMinutes: 5,
      inboundTrailers: 50,
      outboundTrailers: 50,
    },
  },
  {
    label: 'DockPass Verification',
    description: 'Test digital freight credential verification.',
    values: {
      name: 'DockPass Verification Scenario',
      dockPassEnabled: true,
      verificationSavingsMinutes: 5,
      inboundTrailers: 50,
      outboundTrailers: 50,
    },
  },
  {
    label: 'Full VIDWMS Integration',
    description: 'Combine dock videos and digital verification.',
    values: {
      name: 'Integrated VIDWMS Dock Operations',
      videoEnabled: true,
      dockPassEnabled: true,
      videoSavingsMinutes: 5,
      verificationSavingsMinutes: 5,
      inboundTrailers: 60,
      outboundTrailers: 60,
    },
  },
];

/* =========================================================
   STYLES
========================================================= */

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
    paddingBottom: '32px',
    minWidth: '0',
  },

  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: '16px',
  },

  heading: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },

  brand: {
    color: BRAND.primary,
    fontWeight: 700,
    fontSize: '13px',
    letterSpacing: '1px',
  },

  subtitle: {
    color: tokens.colorNeutralForeground3,
  },

  card: {
    padding: '20px',
    minWidth: '0',
  },

  sectionTitle: {
    display: 'block',
    marginBottom: '12px',
  },

  chips: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '10px',
  },

  chip: {
    padding: '10px 16px',
    borderRadius: '8px',
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: 600,
    transitionProperty: 'background-color, border-color',
    transitionDuration: '0.2s',

    ':hover': {
      backgroundColor: BRAND.light,
      borderColor: BRAND.primary,
      color: BRAND.secondary,
    },
  },

  grid2: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '16px',

    '@media (max-width: 800px)': {
      gridTemplateColumns: '1fr',
    },
  },

  grid3: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gap: '12px',

    '@media (max-width: 800px)': {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    },

    '@media (max-width: 480px)': {
      gridTemplateColumns: '1fr',
    },
  },

  grid4: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: '12px',

    '@media (max-width: 1000px)': {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    },

    '@media (max-width: 480px)': {
      gridTemplateColumns: '1fr',
    },
  },

  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    minWidth: '0',
  },

  fieldLabel: {
    fontSize: '12px',
    fontWeight: 600,
    color: tokens.colorNeutralForeground2,
  },

  fieldInput: {
    width: '100%',
  },

  fieldSuffix: {
    fontSize: '11px',
    color: tokens.colorNeutralForeground3,
  },

  metricCard: {
    padding: '16px',
    minWidth: '0',
    borderRadius: '8px',
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
  },

  metricLabel: {
    fontSize: '12px',
    color: tokens.colorNeutralForeground3,
  },

  metricValue: {
    display: 'block',
    fontSize: '28px',
    fontWeight: 700,
    marginTop: '8px',
    overflowWrap: 'anywhere',
  },

  metricDescription: {
    display: 'block',
    fontSize: '11px',
    marginTop: '6px',
    color: tokens.colorNeutralForeground3,
  },

  integrationCard: {
    padding: '16px',
    borderRadius: '8px',
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground3,
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },

  integrationHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '10px',
  },

  actions: {
    display: 'flex',
    gap: '10px',
    flexWrap: 'wrap',
    marginTop: '16px',
  },

  chart: {
    width: '100%',
    height: '280px',
    minWidth: '0',
    marginTop: '16px',
  },

  tabs: {
    marginTop: '4px',
    overflowX: 'auto',
  },

  recommendation: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    padding: '14px 16px',
    borderLeftWidth: '4px',
    borderLeftStyle: 'solid',
    borderLeftColor: BRAND.primary,
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: '6px',
    marginBottom: '10px',
  },

  tableContainer: {
    overflowX: 'auto',
  },

  aiInput: {
    width: '100%',
    minHeight: '110px',
  },

  aiResult: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    marginTop: '16px',
    padding: '16px',
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: '8px',
  },

  notice: {
    padding: '12px 14px',
    borderRadius: '6px',
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground2,
  },

  error: {
    color: BRAND.danger,
    fontSize: '13px',
  },

  link: {
    color: BRAND.primary,
    fontWeight: 600,
    textDecoration: 'none',

    ':hover': {
      textDecoration: 'underline',
    },
  },

  comparisonCard: {
    padding: '16px',
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: '8px',
  },
});

/* =========================================================
   UTILITIES
========================================================= */

function clamp(
  value: number,
  minimum: number,
  maximum: number,
): number {
  if (!Number.isFinite(value)) {
    return minimum;
  }

  return Math.min(maximum, Math.max(minimum, value));
}

function round(value: number, precision = 1): number {
  const factor = 10 ** precision;

  return Math.round(value * factor) / factor;
}

function currency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

function number(value: number): string {
  return value.toLocaleString('en-US', {
    maximumFractionDigits: 1,
  });
}

function getRiskColor(
  risk: RiskLevel,
): 'success' | 'warning' | 'danger' {
  if (risk === 'critical' || risk === 'high') {
    return 'danger';
  }

  if (risk === 'moderate') {
    return 'warning';
  }

  return 'success';
}

function priorityColor(
  priority: DockRecommendation['priority'],
): string {
  if (priority === 'critical') return BRAND.danger;
  if (priority === 'high') return BRAND.warning;
  if (priority === 'medium') return BRAND.primary;

  return BRAND.success;
}

function normalizeScenario(
  scenario: DockScenario,
): DockScenario {
  const totalDoors = Math.floor(
    clamp(scenario.totalDoors, 1, 500),
  );

  return {
    ...scenario,

    totalDoors,

    unavailableDoors: Math.floor(
      clamp(scenario.unavailableDoors, 0, totalDoors),
    ),

    inboundTrailers: Math.floor(
      clamp(scenario.inboundTrailers, 0, 10000),
    ),

    outboundTrailers: Math.floor(
      clamp(scenario.outboundTrailers, 0, 10000),
    ),

    existingBacklog: Math.floor(
      clamp(scenario.existingBacklog, 0, 10000),
    ),

    serviceMinutes: clamp(
      scenario.serviceMinutes,
      15,
      480,
    ),

    availableWorkers: Math.floor(
      clamp(scenario.availableWorkers, 0, 5000),
    ),

    workersPerDoor: Math.floor(
      clamp(scenario.workersPerDoor, 1, 20),
    ),

    simulationHours: Math.floor(
      clamp(scenario.simulationHours, 1, 24),
    ),

    detentionFreeMinutes: clamp(
      scenario.detentionFreeMinutes,
      0,
      1440,
    ),

    detentionHourlyRate: clamp(
      scenario.detentionHourlyRate,
      0,
      10000,
    ),

    videoSavingsMinutes: clamp(
      scenario.videoSavingsMinutes,
      0,
      60,
    ),

    verificationSavingsMinutes: clamp(
      scenario.verificationSavingsMinutes,
      0,
      60,
    ),
  };
}

/* =========================================================
   DOCK SIMULATION ENGINE

   Assumptions:
   - Shared inbound and outbound door pool.
   - Uniform trailer arrivals across the selected window.
   - Constant average service duration.
   - Fixed staffing and door availability.
   - Existing queued trailers are present at time zero.
   - Detention is estimated from queue waiting time only.
========================================================= */

function simulateDock(
  rawScenario: DockScenario,
): DockMetrics {
  const scenario = normalizeScenario(rawScenario);

  const availableDoors = Math.max(
    0,
    scenario.totalDoors - scenario.unavailableDoors,
  );

  const staffedDoors = Math.floor(
    scenario.availableWorkers / scenario.workersPerDoor,
  );

  const effectiveDoors = Math.min(
    availableDoors,
    staffedDoors,
  );

  const laborShortage = Math.max(
    0,
    availableDoors * scenario.workersPerDoor -
      scenario.availableWorkers,
  );

  const videoSavings = scenario.videoEnabled
    ? scenario.videoSavingsMinutes
    : 0;

  const verificationSavings = scenario.dockPassEnabled
    ? scenario.verificationSavingsMinutes
    : 0;

  const effectiveServiceMinutes = Math.max(
    15,
    scenario.serviceMinutes -
      videoSavings -
      verificationSavings,
  );

  const incomingTrailers =
    scenario.inboundTrailers +
    scenario.outboundTrailers;

  const totalTrailers =
    incomingTrailers + scenario.existingBacklog;

  const horizonMinutes = scenario.simulationHours * 60;

  const capacity =
    effectiveDoors *
    Math.floor(horizonMinutes / effectiveServiceMinutes);

  const doorAvailability = Array<number>(
    effectiveDoors,
  ).fill(0);

  const arrivalTimes: number[] = [
    ...Array<number>(scenario.existingBacklog).fill(0),
  ];

  for (let i = 0; i < incomingTrailers; i += 1) {
    arrivalTimes.push(
      ((i + 0.5) / incomingTrailers) * horizonMinutes,
    );
  }

  const completionTimes: number[] = [];

  let completed = 0;
  let totalWait = 0;
  let detentionExposure = 0;
  let occupiedMinutes = 0;

  for (const arrival of arrivalTimes) {
    if (effectiveDoors === 0) {
      const wait = Math.max(
        0,
        horizonMinutes - arrival,
      );

      totalWait += wait;

      detentionExposure +=
        (Math.max(
          0,
          wait - scenario.detentionFreeMinutes,
        ) /
          60) *
        scenario.detentionHourlyRate;

      continue;
    }

    let doorIndex = 0;

    for (
      let i = 1;
      i < doorAvailability.length;
      i += 1
    ) {
      if (
        doorAvailability[i] <
        doorAvailability[doorIndex]
      ) {
        doorIndex = i;
      }
    }

    const serviceStart = Math.max(
      arrival,
      doorAvailability[doorIndex],
    );

    const serviceEnd =
      serviceStart + effectiveServiceMinutes;

    doorAvailability[doorIndex] = serviceEnd;

    completionTimes.push(serviceEnd);

    const observedWait = Math.max(
      0,
      Math.min(serviceStart, horizonMinutes) - arrival,
    );

    totalWait += observedWait;

    detentionExposure +=
      (Math.max(
        0,
        observedWait - scenario.detentionFreeMinutes,
      ) /
        60) *
      scenario.detentionHourlyRate;

    occupiedMinutes += Math.max(
      0,
      Math.min(serviceEnd, horizonMinutes) -
        Math.min(serviceStart, horizonMinutes),
    );

    if (serviceEnd <= horizonMinutes) {
      completed += 1;
    }
  }

  const backlog = Math.max(
    0,
    totalTrailers - completed,
  );

  const utilization =
    effectiveDoors > 0
      ? round(
          (occupiedMinutes /
            (effectiveDoors * horizonMinutes)) *
            100,
        )
      : 0;

  const estimatedWaitMinutes =
    totalTrailers > 0
      ? round(totalWait / totalTrailers)
      : 0;

  const timeline: DockTimelineEntry[] = [];

  for (
    let hour = 1;
    hour <= scenario.simulationHours;
    hour += 1
  ) {
    const start = (hour - 1) * 60;
    const end = hour * 60;

    const arrivals = arrivalTimes.filter(
      time => time >= start && time < end,
    ).length;

    const hourlyCompleted = completionTimes.filter(
      time => time > start && time <= end,
    ).length;

    const cumulativeArrivals = arrivalTimes.filter(
      time => time < end,
    ).length;

    const cumulativeCompleted = completionTimes.filter(
      time => time <= end,
    ).length;

    timeline.push({
      hour: `Hour ${hour}`,
      arrivals,
      completed: hourlyCompleted,
      backlog: Math.max(
        0,
        cumulativeArrivals - cumulativeCompleted,
      ),
      capacity: round(
        (effectiveDoors * 60) /
          effectiveServiceMinutes,
      ),
    });
  }

  let risk: RiskLevel = 'low';

  const backlogRatio =
    totalTrailers > 0 ? backlog / totalTrailers : 0;

  if (
    (effectiveDoors === 0 && totalTrailers > 0) ||
    backlogRatio >= 0.4
  ) {
    risk = 'critical';
  } else if (
    backlogRatio >= 0.2 ||
    estimatedWaitMinutes >= 90
  ) {
    risk = 'high';
  } else if (
    backlog > 0 ||
    utilization >= 85 ||
    laborShortage > 0
  ) {
    risk = 'moderate';
  }

  return {
    availableDoors,
    staffedDoors,
    effectiveDoors,
    totalTrailers,
    effectiveServiceMinutes,
    capacity,
    completed,
    backlog,
    utilization,
    estimatedWaitMinutes,
    detentionExposure: round(detentionExposure, 2),
    laborShortage,
    risk,
    timeline,
  };
}

/* =========================================================
   RECOMMENDATION ENGINE
========================================================= */

function generateRecommendations(
  scenario: DockScenario,
  metrics: DockMetrics,
): DockRecommendation[] {
  const recommendations: DockRecommendation[] = [];

  if (metrics.effectiveDoors === 0) {
    recommendations.push({
      id: 'no-doors',
      priority: 'critical',
      title: 'No operational dock capacity',
      description:
        'Restore compatible dock doors and qualified staffing before accepting additional appointments.',
    });
  }

  if (metrics.backlog > 0) {
    recommendations.push({
      id: 'backlog',
      priority:
        metrics.risk === 'critical'
          ? 'critical'
          : 'high',
      title: 'Reduce projected trailer backlog',
      description:
        `${metrics.backlog} trailers are projected ` +
        'to remain unfinished at the end of the selected ' +
        'window. Review appointment spacing, priority loads, ' +
        'door compatibility and shift capacity.',
    });
  }

  if (metrics.laborShortage > 0) {
    recommendations.push({
      id: 'labor',
      priority: 'high',
      title: 'Review dock staffing requirements',
      description:
        `An additional ${metrics.laborShortage} qualified ` +
        'workers would be required to staff every available ' +
        'door under the selected staffing assumptions.',
    });
  }

  if (scenario.unavailableDoors > 0) {
    recommendations.push({
      id: 'door-availability',
      priority: 'medium',
      title: 'Review unavailable dock doors',
      description:
        `${scenario.unavailableDoors} dock doors are ` +
        'unavailable. Coordinate maintenance and evaluate ' +
        'compatible alternative doors before reassignment.',
    });
  }

  if (metrics.detentionExposure > 0) {
    recommendations.push({
      id: 'detention',
      priority: 'high',
      title: 'Potential carrier detention exposure',
      description:
        `Estimated queue-related detention exposure is ` +
        `${currency(metrics.detentionExposure)}. ` +
        'Review carrier-specific contracts and actual ' +
        'arrival, service and release timestamps.',
    });
  }

  if (!scenario.videoEnabled) {
    recommendations.push({
      id: 'video',
      priority: 'medium',
      title: 'Evaluate VIDWMS dock video instructions',
      description:
        'Test short, location-specific videos showing ' +
        'drivers the correct entrance, staging area and ' +
        'assigned dock door. Measure actual time savings ' +
        'before applying them to production forecasts.',
    });
  }

  if (!scenario.dockPassEnabled) {
    recommendations.push({
      id: 'dockpass',
      priority: 'medium',
      title: 'Evaluate digital freight verification',
      description:
        'Test VIDWMS Pass for shipment authorization, ' +
        'driver check-in and custody verification. ' +
        'Measure verification time and exception rates.',
    });
  }

  if (
    metrics.backlog === 0 &&
    metrics.laborShortage === 0
  ) {
    recommendations.push({
      id: 'healthy',
      priority: 'low',
      title: 'Projected demand is manageable',
      description:
        'The selected assumptions indicate that all ' +
        'trailers can be completed within the planning ' +
        'window. Continue monitoring actual operations.',
    });
  }

  return recommendations;
}

/* =========================================================
   LOCAL SCENARIO HISTORY
========================================================= */

function readSavedScenarios(): SavedScenario[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      item =>
        item &&
        typeof item.id === 'string' &&
        item.scenario &&
        item.metrics,
    ) as SavedScenario[];
  } catch {
    return [];
  }
}

function writeSavedScenarios(
  scenarios: SavedScenario[],
): boolean {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(scenarios.slice(0, 50)),
    );

    return true;
  } catch {
    return false;
  }
}

/* =========================================================
   REUSABLE NUMERIC INPUT
========================================================= */

function NumericField({
  label,
  value,
  minimum = 0,
  maximum = 10000,
  step = 1,
  suffix,
  onChange,
}: NumericFieldProps) {
  const styles = useStyles();

  return (
    <div className={styles.field}>
      <Text className={styles.fieldLabel}>
        {label}
      </Text>

      <Input
        aria-label={label}
        type="number"
        min={minimum}
        max={maximum}
        step={step}
        value={String(value)}
        className={styles.fieldInput}
        onChange={(_, data) => {
          if (data.value.trim() === '') {
            onChange(minimum);
            return;
          }

          const parsed = Number(data.value);

          if (Number.isFinite(parsed)) {
            onChange(
              clamp(parsed, minimum, maximum),
            );
          }
        }}
      />

      {suffix && (
        <Text className={styles.fieldSuffix}>
          {suffix}
        </Text>
      )}
    </div>
  );
}

/* =========================================================
   METRIC CARD
========================================================= */

function MetricCard({
  label,
  value,
  description,
  color,
}: {
  label: string;
  value: string | number;
  description?: string;
  color?: string;
}) {
  const styles = useStyles();

  return (
    <div className={styles.metricCard}>
      <Text className={styles.metricLabel}>
        {label}
      </Text>

      <Text
        className={styles.metricValue}
        style={{ color }}
      >
        {value}
      </Text>

      {description && (
        <Text className={styles.metricDescription}>
          {description}
        </Text>
      )}
    </div>
  );
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function ScenarioPlanner() {
  const styles = useStyles();

  const [scenario, setScenario] =
    useState<DockScenario>({
      ...DEFAULT_SCENARIO,
    });

  const [activeTab, setActiveTab] =
    useState<PlannerTab>('overview');

  const [savedScenarios, setSavedScenarios] =
    useState<SavedScenario[]>(readSavedScenarios);

  const [compareIds, setCompareIds] =
    useState<string[]>([]);

  const [legacyHistory, setLegacyHistory] =
    useState<LegacyHistoryEntry[]>([]);

  const [aiQuestion, setAiQuestion] = useState('');

  const [aiResult, setAiResult] =
    useState<LegacyAIResult | null>(null);

  const [aiRunning, setAiRunning] =
    useState(false);

  const [aiError, setAiError] =
    useState<string | null>(null);

  const [notification, setNotification] =
    useState('');

  const pollRef = useRef<
    ReturnType<typeof setInterval> | null
  >(null);

  const pollStartedRef = useRef(0);

  const requestRunningRef = useRef(false);

  const aiActiveRef = useRef(false);

  /* =======================================================
     CALCULATED RESULTS
  ======================================================= */

  const normalizedScenario = useMemo(
    () => normalizeScenario(scenario),
    [scenario],
  );

  const metrics = useMemo(
    () => simulateDock(normalizedScenario),
    [normalizedScenario],
  );

  const baseline = useMemo(
    () =>
      simulateDock({
        ...normalizedScenario,
        videoEnabled: false,
        dockPassEnabled: false,
      }),
    [normalizedScenario],
  );

  const recommendations = useMemo(
    () =>
      generateRecommendations(
        normalizedScenario,
        metrics,
      ),
    [normalizedScenario, metrics],
  );

  const comparisonData = useMemo(
    () => [
      {
        name: 'Completed',
        Baseline: baseline.completed,
        Projected: metrics.completed,
      },
      {
        name: 'Unfinished',
        Baseline: baseline.backlog,
        Projected: metrics.backlog,
      },
    ],
    [baseline, metrics],
  );

  const detentionSavings = Math.max(
    0,
    baseline.detentionExposure -
      metrics.detentionExposure,
  );

  const serviceSavings = Math.max(
    0,
    baseline.effectiveServiceMinutes -
      metrics.effectiveServiceMinutes,
  );

  const selectedScenarios = savedScenarios.filter(
    item => compareIds.includes(item.id),
  );

  /* =======================================================
     UPDATE SCENARIO
  ======================================================= */

  function updateScenario<
    K extends keyof DockScenario,
  >(
    key: K,
    value: DockScenario[K],
  ) {
    setScenario(previous =>
      normalizeScenario({
        ...previous,
        [key]: value,
      }),
    );
  }

  function applyPreset(
    values: Partial<DockScenario>,
  ) {
    setScenario(
      normalizeScenario({
        ...DEFAULT_SCENARIO,
        ...values,
      }),
    );

    setActiveTab('overview');
    setNotification('');
  }

  function resetScenario() {
    setScenario({
      ...DEFAULT_SCENARIO,
    });

    setNotification('Scenario reset.');
  }

  /* =======================================================
     SAVE AND EXPORT
  ======================================================= */

  function saveScenario() {
    const entry: SavedScenario = {
      id:
        typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`,

      createdAt: new Date().toISOString(),

      scenario: {
        ...normalizedScenario,
      },

      metrics: {
        ...metrics,
      },
    };

    const next = [
      entry,
      ...savedScenarios,
    ].slice(0, 50);

    setSavedScenarios(next);

    const saved = writeSavedScenarios(next);

    setNotification(
      saved
        ? 'Scenario saved on this device.'
        : 'Scenario saved for this session only.',
    );
  }

  function deleteScenario(id: string) {
    const next = savedScenarios.filter(
      item => item.id !== id,
    );

    setSavedScenarios(next);

    setCompareIds(previous =>
      previous.filter(value => value !== id),
    );

    writeSavedScenarios(next);
  }

  function loadScenario(entry: SavedScenario) {
    setScenario(
      normalizeScenario(entry.scenario),
    );

    setActiveTab('overview');

    setNotification(
      `Loaded ${entry.scenario.name}.`,
    );
  }

  function exportScenario() {
    const payload = {
      product: 'VIDWMS Dock Intelligence',
      exportedAt: new Date().toISOString(),
      simulationType: 'planning-estimate',
      scenario: normalizedScenario,
      baseline,
      projected: metrics,
      recommendations,
    };

    const blob = new Blob(
      [JSON.stringify(payload, null, 2)],
      {
        type: 'application/json',
      },
    );

    const url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');

    anchor.href = url;

    anchor.download =
      'vidwms-dock-scenario-' +
      Date.now() +
      '.json';

    document.body.appendChild(anchor);

    anchor.click();

    anchor.remove();

    window.setTimeout(
      () => URL.revokeObjectURL(url),
      1000,
    );
  }

  /* =======================================================
     EXISTING BACKEND HISTORY
  ======================================================= */

  const loadLegacyHistory = useCallback(async () => {
    try {
      const response = await fetch(
        '/api/scenarios',
        {
          headers: getSessionHeader(),
        },
      );

      if (!response.ok) return;

      const data: unknown = await response.json();

      if (Array.isArray(data)) {
        setLegacyHistory(
          data as LegacyHistoryEntry[],
        );
      }
    } catch {
      // Local simulation remains available.
    }
  }, []);

  useEffect(() => {
    void loadLegacyHistory();
  }, [loadLegacyHistory]);

  /* =======================================================
     EXISTING AI COPILOT INTEGRATION
  ======================================================= */

  const stopPolling = useCallback(() => {
    aiActiveRef.current = false;

    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const handleAIResult = useCallback(
    (result: LegacyAIResult) => {
      if (!aiActiveRef.current) return;

      stopPolling();

      setAiResult(result);
      setAiRunning(false);
      setAiError(null);

      void loadLegacyHistory();
    },
    [stopPolling, loadLegacyHistory],
  );

  const pollAIResult = useCallback(async () => {
    if (
      !aiActiveRef.current ||
      requestRunningRef.current
    ) {
      return;
    }

    if (
      Date.now() - pollStartedRef.current >
      180000
    ) {
      stopPolling();

      setAiRunning(false);

      setAiError(
        'The AI request timed out. Your local dock ' +
          'simulation remains available.',
      );

      return;
    }

    requestRunningRef.current = true;

    try {
      const response = await fetch(
        '/api/reports/latest',
        {
          headers: getSessionHeader(),
        },
      );

      if (!response.ok) return;

      const data =
        (await response.json()) as ReportResponse;

      if (
        aiActiveRef.current &&
        data.result?.pending_scenario
      ) {
        handleAIResult(
          data.result.pending_scenario,
        );
      }
    } catch {
      // Retry until timeout or cancellation.
    } finally {
      requestRunningRef.current = false;
    }
  }, [handleAIResult, stopPolling]);

  const startPolling = useCallback(() => {
    if (pollRef.current) return;

    aiActiveRef.current = true;
    pollStartedRef.current = Date.now();

    pollRef.current = setInterval(
      () => {
        void pollAIResult();
      },
      2000,
    );
  }, [pollAIResult]);

  useEffect(() => {
    const handleStart = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          name?: string;
        }>
      ).detail;

      if (
        detail?.name === 'scenario_analysis' &&
        aiActiveRef.current
      ) {
        setAiRunning(true);
        startPolling();
      }
    };

    const handleComplete = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          name?: string;
        }>
      ).detail;

      if (
        detail?.name === 'scenario_analysis' &&
        aiActiveRef.current
      ) {
        void pollAIResult();
      }
    };

    window.addEventListener(
      TOOL_START_EVENT,
      handleStart,
    );

    window.addEventListener(
      TOOL_COMPLETE_EVENT,
      handleComplete,
    );

    return () => {
      window.removeEventListener(
        TOOL_START_EVENT,
        handleStart,
      );

      window.removeEventListener(
        TOOL_COMPLETE_EVENT,
        handleComplete,
      );

      stopPolling();
    };
  }, [
    startPolling,
    stopPolling,
    pollAIResult,
  ]);

  async function runAIAnalysis() {
    if (aiRunning) return;

    setAiRunning(true);
    setAiResult(null);
    setAiError(null);
    setActiveTab('ai');

    const prompt = `
Run scenario analysis for VIDWMS Dock Intelligence.

You are assisting a warehouse dock operations manager.

Do not assume aerospace production, aircraft parts,
titanium suppliers, or manufacturing program data.

Use the following user-provided dock planning inputs.

Facility: ${normalizedScenario.facility}
Scenario: ${normalizedScenario.name}

Total dock doors: ${normalizedScenario.totalDoors}
Unavailable doors: ${normalizedScenario.unavailableDoors}
Staffed operational doors: ${metrics.effectiveDoors}

Inbound trailers: ${normalizedScenario.inboundTrailers}
Outbound trailers: ${normalizedScenario.outboundTrailers}
Existing unfinished trailers: ${normalizedScenario.existingBacklog}

Available workers: ${normalizedScenario.availableWorkers}
Workers per active door: ${normalizedScenario.workersPerDoor}

Planning window: ${normalizedScenario.simulationHours} hours
Average service duration: ${metrics.effectiveServiceMinutes} minutes

VIDWMS video enabled: ${normalizedScenario.videoEnabled}
DockPass verification enabled: ${normalizedScenario.dockPassEnabled}

Deterministic simulation results:

Completed trailers: ${metrics.completed}
Unfinished trailers: ${metrics.backlog}
Estimated dock utilization: ${metrics.utilization}%
Average observed queue wait: ${metrics.estimatedWaitMinutes} minutes
Estimated detention exposure: ${currency(metrics.detentionExposure)}
Risk classification: ${metrics.risk}

Provide:

1. Operational risk assessment.
2. Dock appointment recommendations.
3. Trailer congestion mitigation.
4. Labor allocation recommendations.
5. Carrier communication recommendations.
6. Location-specific VIDWMS video opportunities.
7. DockPass shipment verification opportunities.

Treat all results as planning estimates.
Do not invent live warehouse records.
Do not execute dock assignments or payments.
If the existing tools do not support dock operations,
state that limitation explicitly.

Additional user question:
${aiQuestion.trim() || 'Recommend operational improvements.'}
`.trim();

    try {
      // Clear the previous report before requesting
      // a new result through the legacy report mailbox.
      const response = await fetch(
        '/api/reports/latest',
        {
          method: 'DELETE',
          headers: getSessionHeader(),
        },
      );

      if (
        !response.ok &&
        response.status !== 404
      ) {
        throw new Error(
          'Unable to prepare the AI report session.',
        );
      }

      startPolling();

      setPendingChatMessage(prompt);
    } catch (error: unknown) {
      stopPolling();

      setAiRunning(false);

      setAiError(
        error instanceof Error
          ? error.message
          : 'Unable to start AI analysis.',
      );
    }
  }

  function cancelAIAnalysis() {
    stopPolling();

    setAiRunning(false);

    setAiError(
      'Stopped waiting for the AI result. ' +
        'The backend request may still be running.',
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className={styles.root}>

      {/* VIDWMS HEADER */}

      <div className={styles.header}>
        <div className={styles.heading}>
          <Text className={styles.brand}>
            VIDWMS DOCK INTELLIGENCE
          </Text>

          <Text size={600} weight="bold">
            Dock Scenario Planner
          </Text>

          <Text className={styles.subtitle}>
            Predict congestion, evaluate dock capacity,
            and plan trailer movement before disruptions
            affect warehouse operations.
          </Text>
        </div>

        <Badge
          appearance="filled"
          color={getRiskColor(metrics.risk)}
          size="large"
        >
          {metrics.risk.toUpperCase()} RISK
        </Badge>
      </div>

      <div className={styles.notice}>
        <Text size={200}>
          Planning simulator — results are based on
          manually entered assumptions, not live
          warehouse or carrier records.
        </Text>
      </div>

      {/* QUICK SCENARIOS */}

      <Card className={styles.card}>
        <Text
          size={400}
          weight="semibold"
          className={styles.sectionTitle}
        >
          Quick Dock Scenarios
        </Text>

        <div className={styles.chips}>
          {SCENARIO_PRESETS.map(preset => (
            <button
              key={preset.label}
              type="button"
              className={styles.chip}
              title={preset.description}
              onClick={() =>
                applyPreset(preset.values)
              }
            >
              {preset.label}
            </button>
          ))}
        </div>
      </Card>

      {/* SCENARIO CONFIGURATION */}

      <Card className={styles.card}>
        <Text
          size={400}
          weight="semibold"
          className={styles.sectionTitle}
        >
          Facility & Scenario Configuration
        </Text>

        <div className={styles.grid2}>
          <div className={styles.field}>
            <Text className={styles.fieldLabel}>
              Facility Name
            </Text>

            <Input
              aria-label="Facility name"
              value={scenario.facility}
              onChange={(_, data) =>
                updateScenario(
                  'facility',
                  data.value,
                )
              }
            />
          </div>

          <div className={styles.field}>
            <Text className={styles.fieldLabel}>
              Scenario Name
            </Text>

            <Input
              aria-label="Scenario name"
              value={scenario.name}
              onChange={(_, data) =>
                updateScenario(
                  'name',
                  data.value,
                )
              }
            />
          </div>
        </div>

        <div style={{ marginTop: 20 }}>
          <div className={styles.grid4}>

            <NumericField
              label="Total Dock Doors"
              value={scenario.totalDoors}
              minimum={1}
              maximum={500}
              onChange={value =>
                updateScenario('totalDoors', value)
              }
            />

            <NumericField
              label="Unavailable Doors"
              value={scenario.unavailableDoors}
              maximum={scenario.totalDoors}
              onChange={value =>
                updateScenario(
                  'unavailableDoors',
                  value,
                )
              }
            />

            <NumericField
              label="Inbound Trailers"
              value={scenario.inboundTrailers}
              onChange={value =>
                updateScenario(
                  'inboundTrailers',
                  value,
                )
              }
            />

            <NumericField
              label="Outbound Trailers"
              value={scenario.outboundTrailers}
              onChange={value =>
                updateScenario(
                  'outboundTrailers',
                  value,
                )
              }
            />

            <NumericField
              label="Existing Backlog"
              value={scenario.existingBacklog}
              suffix="Trailers already waiting"
              onChange={value =>
                updateScenario(
                  'existingBacklog',
                  value,
                )
              }
            />

            <NumericField
              label="Average Service Time"
              value={scenario.serviceMinutes}
              minimum={15}
              maximum={480}
              suffix="Minutes per trailer"
              onChange={value =>
                updateScenario(
                  'serviceMinutes',
                  value,
                )
              }
            />

            <NumericField
              label="Available Workers"
              value={scenario.availableWorkers}
              maximum={5000}
              onChange={value =>
                updateScenario(
                  'availableWorkers',
                  value,
                )
              }
            />

            <NumericField
              label="Workers Per Door"
              value={scenario.workersPerDoor}
              minimum={1}
              maximum={20}
              onChange={value =>
                updateScenario(
                  'workersPerDoor',
                  value,
                )
              }
            />

            <NumericField
              label="Planning Window"
              value={scenario.simulationHours}
              minimum={1}
              maximum={24}
              suffix="Hours"
              onChange={value =>
                updateScenario(
                  'simulationHours',
                  value,
                )
              }
            />

            <NumericField
              label="Detention Free Time"
              value={scenario.detentionFreeMinutes}
              maximum={1440}
              suffix="Minutes"
              onChange={value =>
                updateScenario(
                  'detentionFreeMinutes',
                  value,
                )
              }
            />

            <NumericField
              label="Detention Hourly Rate"
              value={scenario.detentionHourlyRate}
              suffix="USD per hour"
              onChange={value =>
                updateScenario(
                  'detentionHourlyRate',
                  value,
                )
              }
            />

          </div>
        </div>
      </Card>

      {/* VIDWMS PRODUCT INTEGRATIONS */}

      <div className={styles.grid2}>

        <div className={styles.integrationCard}>
          <div className={styles.integrationHeader}>
            <Text size={400} weight="semibold">
              VIDWMS Video
            </Text>

            <Badge
              color={
                scenario.videoEnabled
                  ? 'success'
                  : 'informative'
              }
            >
              {scenario.videoEnabled
                ? 'Simulated ON'
                : 'OFF'}
            </Badge>
          </div>

          <Text size={200}>
            Evaluate potential service-time savings
            from location-specific dock videos,
            driver instructions and visual procedures.
          </Text>

          <Button
            appearance={
              scenario.videoEnabled
                ? 'secondary'
                : 'primary'
            }
            onClick={() =>
              updateScenario(
                'videoEnabled',
                !scenario.videoEnabled,
              )
            }
          >
            {scenario.videoEnabled
              ? 'Disable Video Assumption'
              : 'Enable Video Assumption'}
          </Button>

          <NumericField
            label="Assumed Time Savings"
            value={scenario.videoSavingsMinutes}
            maximum={60}
            suffix="Minutes per trailer"
            onChange={value =>
              updateScenario(
                'videoSavingsMinutes',
                value,
              )
            }
          />

          <a
            href={VIDWMS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.link}
          >
            Open VIDWMS
          </a>
        </div>

        <div className={styles.integrationCard}>
          <div className={styles.integrationHeader}>
            <Text size={400} weight="semibold">
              VIDWMS DockPass
            </Text>

            <Badge
              color={
                scenario.dockPassEnabled
                  ? 'success'
                  : 'informative'
              }
            >
              {scenario.dockPassEnabled
                ? 'Simulated ON'
                : 'OFF'}
            </Badge>
          </div>

          <Text size={200}>
            Evaluate potential time savings from
            digital freight credentials, QR check-in
            and shipment authorization.
          </Text>

          <Button
            appearance={
              scenario.dockPassEnabled
                ? 'secondary'
                : 'primary'
            }
            onClick={() =>
              updateScenario(
                'dockPassEnabled',
                !scenario.dockPassEnabled,
              )
            }
          >
            {scenario.dockPassEnabled
              ? 'Disable DockPass Assumption'
              : 'Enable DockPass Assumption'}
          </Button>

          <NumericField
            label="Assumed Verification Savings"
            value={scenario.verificationSavingsMinutes}
            maximum={60}
            suffix="Minutes per trailer"
            onChange={value =>
              updateScenario(
                'verificationSavingsMinutes',
                value,
              )
            }
          />

          <a
            href={DOCKPASS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.link}
          >
            Open VIDWMS Pass
          </a>
        </div>

      </div>

      {/* ACTIONS */}

      <div className={styles.actions}>
        <Button
          appearance="primary"
          onClick={() => {
            setActiveTab('overview');
            setNotification(
              'Simulation updated using current inputs.',
            );
          }}
        >
          Run Dock Simulation
        </Button>

        <Button
          appearance="secondary"
          onClick={saveScenario}
        >
          Save Scenario
        </Button>

        <Button
          appearance="secondary"
          onClick={exportScenario}
        >
          Export Scenario
        </Button>

        <Button
          appearance="subtle"
          onClick={resetScenario}
        >
          Reset
        </Button>
      </div>

      {notification && (
        <Text
          role="status"
          size={200}
          style={{ color: BRAND.success }}
        >
          {notification}
        </Text>
      )}

      {/* KEY PERFORMANCE INDICATORS */}

      <div className={styles.grid4}>

        <MetricCard
          label="Operational Dock Doors"
          value={metrics.effectiveDoors}
          description={
            `${metrics.availableDoors} physically available`
          }
          color={BRAND.primary}
        />

        <MetricCard
          label="Total Trailer Demand"
          value={number(metrics.totalTrailers)}
          description="Inbound, outbound and existing backlog"
        />

        <MetricCard
          label="Completed Trailers"
          value={number(metrics.completed)}
          description="Projected within planning window"
          color={BRAND.success}
        />

        <MetricCard
          label="Unfinished Trailers"
          value={number(metrics.backlog)}
          description="Waiting or still being serviced"
          color={
            metrics.backlog > 0
              ? BRAND.danger
              : BRAND.success
          }
        />

        <MetricCard
          label="Dock Utilization"
          value={`${metrics.utilization}%`}
          description="Estimated occupied door time"
          color={
            metrics.utilization >= 85
              ? BRAND.warning
              : BRAND.primary
          }
        />

        <MetricCard
          label="Average Queue Wait"
          value={`${metrics.estimatedWaitMinutes} min`}
          description="Observed within simulation window"
        />

        <MetricCard
          label="Detention Exposure"
          value={currency(metrics.detentionExposure)}
          description="Estimated queue-related charges"
          color={
            metrics.detentionExposure > 0
              ? BRAND.danger
              : BRAND.success
          }
        />

        <MetricCard
          label="Additional Workers"
          value={metrics.laborShortage}
          description="To staff all available doors"
          color={
            metrics.laborShortage > 0
              ? BRAND.warning
              : BRAND.success
          }
        />

      </div>

      {/* NAVIGATION */}

      <TabList
        selectedValue={activeTab}
        onTabSelect={(_, data) =>
          setActiveTab(
            data.value as PlannerTab,
          )
        }
        className={styles.tabs}
      >
        <Tab value="overview">
          Overview
        </Tab>

        <Tab value="timeline">
          Trailer Timeline
        </Tab>

        <Tab value="recommendations">
          Recommendations
        </Tab>

        <Tab value="ai">
          Dock Copilot
        </Tab>

        <Tab value="history">
          Scenario History
        </Tab>
      </TabList>

      {/* OVERVIEW TAB */}

      {activeTab === 'overview' && (
        <>
          <div className={styles.grid2}>

            <Card className={styles.card}>
              <Text size={400} weight="semibold">
                Baseline vs. VIDWMS-Assisted Operations
              </Text>

              <div className={styles.chart}>
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  minWidth={0}
                >
                  <BarChart data={comparisonData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                    />

                    <XAxis dataKey="name" />

                    <YAxis allowDecimals={false} />

                    <Tooltip />

                    <Legend />

                    <Bar
                      dataKey="Baseline"
                      fill="#94A3B8"
                      radius={[4, 4, 0, 0]}
                    />

                    <Bar
                      dataKey="Projected"
                      fill={BRAND.primary}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className={styles.card}>
              <Text
                size={400}
                weight="semibold"
                className={styles.sectionTitle}
              >
                Operational Impact
              </Text>

              <div className={styles.grid2}>

                <MetricCard
                  label="Service Time Saved"
                  value={`${serviceSavings} min`}
                  description="Assumed per trailer"
                  color={BRAND.success}
                />

                <MetricCard
                  label="Detention Savings"
                  value={currency(detentionSavings)}
                  description="Modeled difference"
                  color={BRAND.success}
                />

                <MetricCard
                  label="Additional Completions"
                  value={
                    metrics.completed -
                    baseline.completed
                  }
                  description="Compared with baseline"
                  color={BRAND.primary}
                />

                <MetricCard
                  label="Backlog Reduction"
                  value={
                    baseline.backlog -
                    metrics.backlog
                  }
                  description="Compared with baseline"
                  color={BRAND.success}
                />

              </div>
            </Card>

          </div>

          <Card className={styles.card}>
            <Text
              size={400}
              weight="semibold"
              className={styles.sectionTitle}
            >
              Dock Capacity Breakdown
            </Text>

            <div className={styles.tableContainer}>
              <Table size="small">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>
                      Operational Metric
                    </TableHeaderCell>

                    <TableHeaderCell>
                      Baseline
                    </TableHeaderCell>

                    <TableHeaderCell>
                      Projected
                    </TableHeaderCell>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {[
                    {
                      label: 'Physical doors available',
                      baseline: baseline.availableDoors,
                      projected: metrics.availableDoors,
                    },
                    {
                      label: 'Staffed operational doors',
                      baseline: baseline.effectiveDoors,
                      projected: metrics.effectiveDoors,
                    },
                    {
                      label: 'Service time (minutes)',
                      baseline:
                        baseline.effectiveServiceMinutes,
                      projected:
                        metrics.effectiveServiceMinutes,
                    },
                    {
                      label: 'Maximum theoretical completions',
                      baseline: baseline.capacity,
                      projected: metrics.capacity,
                    },
                    {
                      label: 'Simulated completions',
                      baseline: baseline.completed,
                      projected: metrics.completed,
                    },
                    {
                      label: 'Unfinished trailers',
                      baseline: baseline.backlog,
                      projected: metrics.backlog,
                    },
                    {
                      label: 'Detention exposure',
                      baseline: currency(
                        baseline.detentionExposure,
                      ),
                      projected: currency(
                        metrics.detentionExposure,
                      ),
                    },
                  ].map(item => (
                    <TableRow key={item.label}>
                      <TableCell>
                        {item.label}
                      </TableCell>

                      <TableCell>
                        {item.baseline}
                      </TableCell>

                      <TableCell>
                        <Text weight="semibold">
                          {item.projected}
                        </Text>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        </>
      )}

      {/* TRAILER TIMELINE */}

      {activeTab === 'timeline' && (
        <>
          <Card className={styles.card}>
            <Text size={400} weight="semibold">
              Hourly Trailer Congestion
            </Text>

            <div className={styles.chart}>
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
              >
                <AreaChart data={metrics.timeline}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                  />

                  <XAxis dataKey="hour" />

                  <YAxis allowDecimals={false} />

                  <Tooltip />

                  <Legend />

                  <Area
                    type="monotone"
                    dataKey="arrivals"
                    name="Arrivals"
                    stroke={BRAND.primary}
                    fill={BRAND.light}
                    fillOpacity={0.6}
                  />

                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke={BRAND.success}
                    fill="#BBF7D0"
                    fillOpacity={0.5}
                  />

                  <Area
                    type="monotone"
                    dataKey="backlog"
                    name="Unfinished"
                    stroke={BRAND.danger}
                    fill="#FECACA"
                    fillOpacity={0.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className={styles.card}>
            <Text
              size={400}
              weight="semibold"
              className={styles.sectionTitle}
            >
              Hourly Operations Forecast
            </Text>

            <div className={styles.tableContainer}>
              <Table size="small">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>
                      Time
                    </TableHeaderCell>

                    <TableHeaderCell>
                      Arrivals
                    </TableHeaderCell>

                    <TableHeaderCell>
                      Completed
                    </TableHeaderCell>

                    <TableHeaderCell>
                      Capacity / Hr
                    </TableHeaderCell>

                    <TableHeaderCell>
                      Unfinished
                    </TableHeaderCell>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {metrics.timeline.map(entry => (
                    <TableRow key={entry.hour}>
                      <TableCell>
                        {entry.hour}
                      </TableCell>

                      <TableCell>
                        {entry.arrivals}
                      </TableCell>

                      <TableCell>
                        {entry.completed}
                      </TableCell>

                      <TableCell>
                        {entry.capacity}
                      </TableCell>

                      <TableCell>
                        <Badge
                          color={
                            entry.backlog > 0
                              ? 'warning'
                              : 'success'
                          }
                        >
                          {entry.backlog}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        </>
      )}

      {/* RECOMMENDATIONS */}

      {activeTab === 'recommendations' && (
        <Card className={styles.card}>
          <Text
            size={400}
            weight="semibold"
            className={styles.sectionTitle}
          >
            Recommended Operational Actions
          </Text>

          {recommendations.map(item => (
            <div
              key={item.id}
              className={styles.recommendation}
              style={{
                borderLeftColor:
                  priorityColor(item.priority),
              }}
            >
              <div>
                <Badge
                  color={
                    item.priority === 'critical'
                      ? 'danger'
                      : item.priority === 'high'
                        ? 'warning'
                        : 'informative'
                  }
                >
                  {item.priority.toUpperCase()}
                </Badge>
              </div>

              <Text weight="semibold" size={300}>
                {item.title}
              </Text>

              <Text size={200}>
                {item.description}
              </Text>
            </div>
          ))}

          <Button
            appearance="primary"
            disabled={aiRunning}
            onClick={() => {
              void runAIAnalysis();
            }}
          >
            Analyze with Dock Copilot
          </Button>
        </Card>
      )}

      {/* AI COPILOT */}

      {activeTab === 'ai' && (
        <Card className={styles.card}>
          <Text
            size={500}
            weight="bold"
            className={styles.sectionTitle}
          >
            VIDWMS Dock Copilot
          </Text>

          <div className={styles.notice}>
            <Text size={200}>
              Experimental integration with the existing
              supply chain AI backend. Dock-specific
              backend tools must be implemented before
              this can provide production dock analysis.
            </Text>
          </div>

          <Text
            size={300}
            style={{
              display: 'block',
              marginTop: 16,
              marginBottom: 12,
            }}
          >
            Ask a question about the current dock
            simulation.
          </Text>

          <Textarea
            aria-label="Dock Copilot question"
            placeholder={
              'Example: How can we reduce trailer ' +
              'waiting time without adding workers?'
            }
            value={aiQuestion}
            disabled={aiRunning}
            onChange={(_, data) =>
              setAiQuestion(data.value)
            }
            className={styles.aiInput}
          />

          <div className={styles.actions}>
            <Button
              appearance="primary"
              disabled={aiRunning}
              onClick={() => {
                void runAIAnalysis();
              }}
            >
              {aiRunning
                ? 'Analyzing...'
                : 'Run AI Dock Analysis'}
            </Button>

            {aiRunning && (
              <Button
                appearance="secondary"
                onClick={cancelAIAnalysis}
              >
                Stop Waiting
              </Button>
            )}
          </div>

          {aiRunning && (
            <div
              className={styles.notice}
              style={{ marginTop: 16 }}
              role="status"
            >
              Waiting for the existing scenario
              analysis backend.
            </div>
          )}

          {aiError && (
            <Text
              role="alert"
              className={styles.error}
              style={{
                display: 'block',
                marginTop: 12,
              }}
            >
              {aiError}
            </Text>
          )}

          {aiResult && (
            <div className={styles.aiResult}>
              <Text weight="semibold" size={400}>
                AI Risk Assessment
              </Text>

              <Text size={300}>
                {aiResult.risk_assessment ||
                  'No risk assessment was returned.'}
              </Text>

              {Array.isArray(
                aiResult.recommended_actions,
              ) &&
                aiResult.recommended_actions.length >
                  0 && (
                  <>
                    <Text weight="semibold">
                      AI Recommendations
                    </Text>

                    <ul
                      style={{
                        margin: 0,
                        paddingLeft: 20,
                      }}
                    >
                      {aiResult.recommended_actions.map(
                        (action, index) => (
                          <li key={index}>
                            <Text size={200}>
                              {action}
                            </Text>
                          </li>
                        ),
                      )}
                    </ul>
                  </>
                )}

              <Text
                size={200}
                className={styles.subtitle}
              >
                AI output is advisory and must be
                checked against actual dock records.
              </Text>
            </div>
          )}
        </Card>
      )}

      {/* SCENARIO HISTORY */}

      {activeTab === 'history' && (
        <>
          <Card className={styles.card}>
            <Text
              size={400}
              weight="semibold"
              className={styles.sectionTitle}
            >
              Saved Dock Scenarios
            </Text>

            {savedScenarios.length === 0 ? (
              <Text className={styles.subtitle}>
                No saved scenarios. Configure and save
                your first dock simulation.
              </Text>
            ) : (
              <div className={styles.tableContainer}>
                <Table size="small">
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>
                        Compare
                      </TableHeaderCell>

                      <TableHeaderCell>
                        Scenario
                      </TableHeaderCell>

                      <TableHeaderCell>
                        Completed
                      </TableHeaderCell>

                      <TableHeaderCell>
                        Unfinished
                      </TableHeaderCell>

                      <TableHeaderCell>
                        Risk
                      </TableHeaderCell>

                      <TableHeaderCell>
                        Actions
                      </TableHeaderCell>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {savedScenarios.map(entry => (
                      <TableRow key={entry.id}>
                        <TableCell>
                          <input
                            type="checkbox"
                            aria-label={
                              `Compare ${entry.scenario.name}`
                            }
                            checked={
                              compareIds.includes(
                                entry.id,
                              )
                            }
                            onChange={event => {
                              const checked =
                                event.target.checked;

                              setCompareIds(previous => {
                                if (!checked) {
                                  return previous.filter(
                                    id =>
                                      id !== entry.id,
                                  );
                                }

                                if (
                                  previous.length >= 2
                                ) {
                                  return previous;
                                }

                                return [
                                  ...previous,
                                  entry.id,
                                ];
                              });
                            }}
                          />
                        </TableCell>

                        <TableCell>
                          <Text weight="semibold">
                            {entry.scenario.name}
                          </Text>

                          <Text
                            size={100}
                            style={{
                              display: 'block',
                            }}
                          >
                            {entry.scenario.facility}
                          </Text>
                        </TableCell>

                        <TableCell>
                          {entry.metrics.completed}
                        </TableCell>

                        <TableCell>
                          {entry.metrics.backlog}
                        </TableCell>

                        <TableCell>
                          <Badge
                            color={getRiskColor(
                              entry.metrics.risk,
                            )}
                          >
                            {entry.metrics.risk}
                          </Badge>
                        </TableCell>

                        <TableCell>
                          <Button
                            size="small"
                            appearance="subtle"
                            onClick={() =>
                              loadScenario(entry)
                            }
                          >
                            Load
                          </Button>

                          <Button
                            size="small"
                            appearance="subtle"
                            onClick={() =>
                              deleteScenario(entry.id)
                            }
                          >
                            Delete
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>

          {selectedScenarios.length === 2 && (
            <Card className={styles.card}>
              <Text
                size={400}
                weight="semibold"
                className={styles.sectionTitle}
              >
                Scenario Comparison
              </Text>

              <div className={styles.grid2}>
                {selectedScenarios.map(entry => (
                  <div
                    key={entry.id}
                    className={styles.comparisonCard}
                  >
                    <Text weight="semibold">
                      {entry.scenario.name}
                    </Text>

                    <Text
                      size={200}
                      style={{ display: 'block' }}
                    >
                      Completed: {entry.metrics.completed}
                    </Text>

                    <Text
                      size={200}
                      style={{ display: 'block' }}
                    >
                      Unfinished: {entry.metrics.backlog}
                    </Text>

                    <Text
                      size={200}
                      style={{ display: 'block' }}
                    >
                      Utilization: {entry.metrics.utilization}%
                    </Text>

                    <Text
                      size={200}
                      style={{ display: 'block' }}
                    >
                      Detention: {
                        currency(
                          entry.metrics.detentionExposure,
                        )
                      }
                    </Text>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {legacyHistory.length > 0 && (
            <Card className={styles.card}>
              <Text
                size={400}
                weight="semibold"
                className={styles.sectionTitle}
              >
                Existing Backend Scenario History
              </Text>

              <Text
                size={200}
                className={styles.subtitle}
              >
                Legacy supply chain scenarios are
                retained separately from dock simulations.
              </Text>

              <div
                className={styles.tableContainer}
                style={{ marginTop: 12 }}
              >
                <Table size="small">
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>
                        Scenario
                      </TableHeaderCell>

                      <TableHeaderCell>
                        Type
                      </TableHeaderCell>

                      <TableHeaderCell>
                        Created
                      </TableHeaderCell>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {legacyHistory.map(entry => (
                      <TableRow key={entry.id}>
                        <TableCell>
                          {entry.name ||
                            entry.scenario_type ||
                            'Scenario'}
                        </TableCell>

                        <TableCell>
                          {entry.scenario_type ||
                            'Legacy'}
                        </TableCell>

                        <TableCell>
                          {entry.created_at?.slice(
                            0,
                            10,
                          ) || 'Unknown'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* MODEL LIMITATIONS */}

      <div className={styles.notice}>
        <Text size={200}>
          VIDWMS Dock Intelligence provides planning
          estimates using simplified arrival, staffing
          and service assumptions. Actual scheduling
          requires door compatibility, equipment,
          carrier agreements, safety constraints and
          verified warehouse data.
        </Text>
      </div>

    </div>
  );
}
