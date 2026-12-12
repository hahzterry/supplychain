import { useEffect, useState } from 'react';

import {
  makeStyles,
  tokens,
  Text,
  Badge,
  Spinner,
  Divider,
} from '@fluentui/react-components';

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

import { getSessionHeader } from '../App';
import { useI18n } from '../i18n';

/* =========================================================
   TYPES
========================================================= */

interface Supplier {
  id?: string;
  name: string;
  name_es?: string;
  name_fr?: string;
  country?: string;
  reliability_score?: number;
  quality_score?: number;
  payment_terms?: string;
  avg_lead_time_days?: number;
  min_lead_time_days?: number;
  max_lead_time_days?: number;
  current_orders?: number;
  total_capacity_units?: number;
  material_types?: string[];
}

interface SupplierContact {
  name?: string;
  role?: string;
  email?: string;
  phone?: string;
}

interface SupplierPerformance {
  month?: string;
  on_time_delivery_pct?: number;
  quality_pass_rate?: number;
}

interface SupplierCertification {
  id?: string;
  name?: string;
  status?: string;
}

interface SupplierPurchaseOrder {
  id: string;
  sku_name?: string;
  qty?: number;
  status?: string;
  expected_delivery?: string;
}

interface SupplierDetail {
  supplier: Supplier;
  contact: SupplierContact | null;
  performance_history: SupplierPerformance[];
  certifications: SupplierCertification[];
  purchase_orders: SupplierPurchaseOrder[];
}

interface SupplierDetailPanelProps {
  supplierId: string;
}

/* =========================================================
   STYLES
========================================================= */

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    paddingBottom: '24px',
    minWidth: '0',
  },

  header: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },

  badges: {
    display: 'flex',
    gap: '6px',
    flexWrap: 'wrap',
    marginTop: '4px',
  },

  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },

  sectionTitle: {
    marginTop: '4px',
  },

  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '8px',
  },

  metricCard: {
    padding: '8px 12px',
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: '6px',
    minWidth: '0',
  },

  metricLabel: {
    fontSize: '11px',
    color: tokens.colorNeutralForeground3,
  },

  metricValue: {
    fontSize: '14px',
    fontWeight: 600,
    overflowWrap: 'anywhere',
  },

  contactRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '8px',
    padding: '4px 0',
  },

  poRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '8px',
    padding: '6px 0',
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
  },

  certBadge: {
    display: 'inline-flex',
    padding: '4px 8px',
    borderRadius: '4px',
    backgroundColor: tokens.colorNeutralBackground3,
    marginRight: '6px',
    marginBottom: '6px',
  },

  chartContainer: {
    width: '100%',
    height: '160px',
    minWidth: '0',
  },

  loadingContainer: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: '160px',
    padding: '24px',
  },

  errorContainer: {
    padding: '16px',
    borderRadius: '6px',
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorPaletteRedForeground1,
  },

  mutedText: {
    color: tokens.colorNeutralForeground3,
  },

  emptyText: {
    fontSize: '12px',
    color: tokens.colorNeutralForeground3,
  },

  orderDetails: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    minWidth: '0',
  },

  orderStatus: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: '4px',
    textAlign: 'right',
  },

  certificationList: {
    display: 'flex',
    flexWrap: 'wrap',
  },
});

/* =========================================================
   HELPERS
========================================================= */

function getReliabilityColor(
  score?: number,
): 'success' | 'warning' | 'danger' | 'informative' {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    return 'informative';
  }

  if (score >= 90) {
    return 'success';
  }

  if (score >= 80) {
    return 'warning';
  }

  return 'danger';
}

function getOrderStatusColor(
  status?: string,
): 'danger' | 'warning' | 'success' | 'informative' {
  switch (status?.toLowerCase()) {
    case 'delayed':
    case 'cancelled':
      return 'danger';

    case 'in_transit':
    case 'pending':
      return 'warning';

    case 'delivered':
    case 'completed':
    case 'received':
      return 'success';

    default:
      return 'informative';
  }
}

function formatNumber(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'N/A';
  }

  return value.toLocaleString();
}

function formatPercentage(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'N/A';
  }

  return `${value}%`;
}

function formatDays(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'N/A';
  }

  return `${value} days`;
}

function formatCapacity(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'N/A';
  }

  return `${(value / 1000).toFixed(0)}K MT`;
}

function formatLeadTimeRange(
  minimum?: number,
  maximum?: number,
): string {
  if (
    typeof minimum !== 'number' ||
    typeof maximum !== 'number' ||
    !Number.isFinite(minimum) ||
    !Number.isFinite(maximum)
  ) {
    return 'N/A';
  }

  return `${minimum}–${maximum}d`;
}

function formatOrderStatus(status?: string): string {
  if (!status) {
    return 'Unknown';
  }

  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase());
}

/* =========================================================
   COMPONENT
========================================================= */

export default function SupplierDetailPanel({
  supplierId,
}: SupplierDetailPanelProps) {
  const styles = useStyles();
  const { lang } = useI18n();

  const [data, setData] = useState<SupplierDetail | null>(null);

  const [loading, setLoading] = useState<boolean>(true);

  const [error, setError] = useState<string | null>(null);

  /* =======================================================
     LOAD SUPPLIER DETAILS
  ======================================================= */

  useEffect(() => {
    const controller = new AbortController();

    async function loadSupplierDetails() {
      setLoading(true);
      setError(null);
      setData(null);

      if (!supplierId?.trim()) {
        setError('A valid supplier ID is required.');
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/suppliers/${encodeURIComponent(supplierId)}/detail`,
          {
            method: 'GET',
            headers: getSessionHeader(),
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error('Supplier not found.');
          }

          if (response.status === 401) {
            throw new Error(
              'Your session has expired. Please sign in again.',
            );
          }

          if (response.status === 403) {
            throw new Error(
              'You do not have permission to view this supplier.',
            );
          }

          throw new Error(
            `Unable to load supplier details (${response.status}).`,
          );
        }

        const result = (await response.json()) as SupplierDetail;

        if (!result?.supplier) {
          throw new Error('Supplier details are unavailable.');
        }

        if (controller.signal.aborted) {
          return;
        }

        setData({
          supplier: result.supplier,
          contact: result.contact ?? null,

          performance_history: Array.isArray(
            result.performance_history,
          )
            ? result.performance_history
            : [],

          certifications: Array.isArray(result.certifications)
            ? result.certifications
            : [],

          purchase_orders: Array.isArray(result.purchase_orders)
            ? result.purchase_orders
            : [],
        });
      } catch (requestError: unknown) {
        if (controller.signal.aborted) {
          return;
        }

        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to load supplier details.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadSupplierDetails();

    return () => {
      controller.abort();
    };
  }, [supplierId]);

  /* =======================================================
     LOADING STATE
  ======================================================= */

  if (loading) {
    return (
      <div className={styles.loadingContainer}>
        <Spinner label="Loading supplier details..." />
      </div>
    );
  }

  /* =======================================================
     ERROR STATE
  ======================================================= */

  if (error || !data?.supplier) {
    return (
      <div className={styles.errorContainer} role="alert">
        <Text weight="semibold">
          {error ?? 'Supplier not found.'}
        </Text>
      </div>
    );
  }

  /* =======================================================
     PREPARE SUPPLIER DATA
  ======================================================= */

  const {
    supplier,
    contact,
    performance_history,
    certifications,
    purchase_orders,
  } = data;

  const reliabilityColor = getReliabilityColor(
    supplier.reliability_score,
  );

  const localizedName =
    lang === 'es'
      ? supplier.name_es
      : lang === 'fr'
        ? supplier.name_fr
        : supplier.name;

  const supplierSubtitle = [
    localizedName || supplier.name,
    supplier.country,
  ]
    .filter(Boolean)
    .join(' — ');

  const materials = Array.isArray(supplier.material_types)
    ? supplier.material_types
    : [];

  const perfChart = performance_history.map(performance => ({
    month: (performance.month ?? '').replace(/^\d{4}-/, ''),

    otd: performance.on_time_delivery_pct ?? null,

    quality: performance.quality_pass_rate ?? null,
  }));

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className={styles.root}>

      {/* Supplier Header */}

      <div className={styles.header}>
        <Text size={400} weight="bold">
          {supplier.name || 'Unknown Supplier'}
        </Text>

        <Text size={200} className={styles.mutedText}>
          {supplierSubtitle}
        </Text>

        <div className={styles.badges}>
          <Badge color={reliabilityColor}>
            Reliability:{' '}
            {formatPercentage(supplier.reliability_score)}
          </Badge>

          <Badge appearance="outline">
            Quality: {formatNumber(supplier.quality_score)}
          </Badge>

          <Badge appearance="outline">
            {supplier.payment_terms || 'Payment terms unavailable'}
          </Badge>
        </div>
      </div>

      <Divider />

      {/* Performance Metrics */}

      <div className={styles.section}>
        <Text
          weight="semibold"
          className={styles.sectionTitle}
        >
          Performance
        </Text>

        <div className={styles.grid}>
          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>
              Avg Lead Time
            </div>

            <div className={styles.metricValue}>
              {formatDays(supplier.avg_lead_time_days)}
            </div>
          </div>

          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>
              Lead Time Range
            </div>

            <div className={styles.metricValue}>
              {formatLeadTimeRange(
                supplier.min_lead_time_days,
                supplier.max_lead_time_days,
              )}
            </div>
          </div>

          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>
              Active Orders
            </div>

            <div className={styles.metricValue}>
              {formatNumber(supplier.current_orders)}
            </div>
          </div>

          <div className={styles.metricCard}>
            <div className={styles.metricLabel}>
              Total Capacity
            </div>

            <div className={styles.metricValue}>
              {formatCapacity(supplier.total_capacity_units)}
            </div>
          </div>
        </div>
      </div>

      {/* Performance Chart */}

      {perfChart.length > 0 && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            6-Month Trend
          </Text>

          <div className={styles.chartContainer}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={perfChart}
                margin={{
                  top: 5,
                  right: 10,
                  left: 0,
                  bottom: 5,
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={tokens.colorNeutralStroke2}
                />

                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 10 }}
                />

                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 10 }}
                  width={35}
                />

                <Tooltip />

                <Line
                  type="monotone"
                  dataKey="otd"
                  name="On-Time Delivery %"
                  stroke="#2D915C"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls={false}
                />

                <Line
                  type="monotone"
                  dataKey="quality"
                  name="Quality Pass %"
                  stroke="#3FA070"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  strokeDasharray="5 5"
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <Divider />

      {/* Supplier Contact */}

      {contact && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            Contact
          </Text>

          <div className={styles.contactRow}>
            <Text size={200}>
              {contact.name || 'Unknown Contact'}
            </Text>

            <Text
              size={200}
              className={styles.mutedText}
            >
              {contact.role || 'Supplier Representative'}
            </Text>
          </div>

          <Text size={200}>
            {contact.email || 'Email unavailable'}
          </Text>

          <Text size={200}>
            {contact.phone || 'Phone unavailable'}
          </Text>
        </div>
      )}

      {/* Materials */}

      <div className={styles.section}>
        <Text
          weight="semibold"
          className={styles.sectionTitle}
        >
          Materials
        </Text>

        {materials.length > 0 ? (
          <div className={styles.badges}>
            {materials.map((material, index) => (
              <Badge
                key={`${material}-${index}`}
                appearance="outline"
                size="small"
              >
                {material}
              </Badge>
            ))}
          </div>
        ) : (
          <Text className={styles.emptyText}>
            No materials available.
          </Text>
        )}
      </div>

      <Divider />

      {/* Certifications */}

      {certifications.length > 0 && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            Certifications
          </Text>

          <div className={styles.certificationList}>
            {certifications.map((certification, index) => (
              <span
                key={certification.id ?? index}
                className={styles.certBadge}
              >
                <Text size={200}>
                  {certification.name || 'Unknown Certification'}

                  {certification.status === 'expiring' &&
                    ' ⚠️'}

                  {certification.status === 'expired' &&
                    ' ❌'}
                </Text>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Purchase Orders */}

      {purchase_orders.length > 0 && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            Active Orders
          </Text>

          {purchase_orders.map(order => (
            <div
              key={order.id}
              className={styles.poRow}
            >
              <div className={styles.orderDetails}>
                <Text size={200} weight="semibold">
                  {order.id}
                </Text>

                <Text size={200}>
                  {order.sku_name || 'Unknown SKU'}
                  {' — '}
                  {formatNumber(order.qty)} units
                </Text>
              </div>

              <div className={styles.orderStatus}>
                <Badge
                  size="small"
                  color={getOrderStatusColor(order.status)}
                >
                  {formatOrderStatus(order.status)}
                </Badge>

                <Text size={100}>
                  Due: {order.expected_delivery || 'TBD'}
                </Text>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
