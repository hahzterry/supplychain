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
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

import { getSessionHeader } from '../App';
import { useDetailDrawer } from '../contexts/DetailDrawerContext';
import { useI18n } from '../i18n';

/* =========================================================
   CLASSIFICATIONS
========================================================= */

const ABC_LABELS: Record<string, string> = {
  A: 'High Value',
  B: 'Medium Value',
  C: 'Low Value',
};

const XYZ_LABELS: Record<string, string> = {
  X: 'Stable Demand',
  Y: 'Variable Demand',
  Z: 'Irregular Demand',
};

/* =========================================================
   TYPES
========================================================= */

interface Sku {
  id: string;
  name: string;
  name_es?: string;
  name_fr?: string;
  category?: string;
  brand?: string;
  abc_class?: string;
  xyz_class?: string;
  active?: boolean;
}

interface Inventory {
  current_stock?: number;
  available_stock?: number;
  in_transit?: number;
  days_of_supply?: number;
  batch_age_days?: number;
  cert_expiry_remaining_pct?: number;
  risk_level?: string;
}

interface Forecast {
  week?: string;
  point_forecast?: number;
  lower_80?: number;
  upper_80?: number;
}

interface AlternativeSupplier {
  supplier_id: string;
  supplier_name: string;
  notes?: string;
  lead_time_days?: number;
  unit_cost_premium_pct?: number;
}

interface QualityResult {
  batch_id?: string;
  test_date?: string;
  overall_result?: string;
}

interface SkuAlert {
  id: string;
  title?: string;
  description?: string;
}

interface PurchaseOrder {
  id: string;
  supplier_name?: string;
  status?: string;
  qty?: number;
}

interface ProductionLine {
  id: string;
  line_name?: string;
  plant?: string;
  current_utilization_pct?: number;
}

interface SkuDetail {
  sku: Sku;
  inventory: Inventory | null;
  forecasts: Forecast[];
  alternatives: AlternativeSupplier[];
  quality_results: QualityResult[];
  alerts: SkuAlert[];
  purchase_orders: PurchaseOrder[];
  production_lines: ProductionLine[];
}

interface SkuDetailPanelProps {
  skuId: string;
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

  alertCard: {
    padding: '8px',
    borderLeft: `3px solid ${tokens.colorPaletteRedBorder2}`,
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: '4px',
  },

  poRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '8px',
    padding: '4px 0',
    fontSize: '12px',
  },

  altRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '8px',
    padding: '6px 0',
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
  },

  qualityRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '8px',
    padding: '4px 0',
  },

  chartContainer: {
    width: '100%',
    height: '140px',
    minWidth: '0',
  },

  mutedText: {
    color: tokens.colorNeutralForeground3,
  },

  supplierLink: {
    cursor: 'pointer',
    color: tokens.colorBrandForeground1,
    backgroundColor: 'transparent',
    border: 'none',
    padding: '0',
    textAlign: 'left',
    fontFamily: 'inherit',
    fontSize: '12px',
    fontWeight: 600,

    ':hover': {
      textDecoration: 'underline',
    },
  },

  loadingContainer: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: '140px',
    padding: '24px',
  },

  errorContainer: {
    padding: '16px',
    borderRadius: '6px',
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorPaletteRedForeground1,
  },

  rightAligned: {
    textAlign: 'right',
    whiteSpace: 'nowrap',
  },

  blockText: {
    display: 'block',
  },
});

/* =========================================================
   HELPERS
========================================================= */

function formatNumber(value?: number): string {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value)
  ) {
    return 'N/A';
  }

  return value.toLocaleString();
}

function formatDays(value?: number): string {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value)
  ) {
    return 'N/A';
  }

  return `${value} days`;
}

function formatPercentage(value?: number): string {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value)
  ) {
    return 'N/A';
  }

  return `${value}%`;
}

function formatPremium(value?: number): string {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value)
  ) {
    return 'N/A';
  }

  return `${value > 0 ? '+' : ''}${value}%`;
}

function formatClassification(
  value: string | undefined,
  labels: Record<string, string>,
): string {
  if (!value) {
    return 'Unclassified';
  }

  const normalized = value.trim().toUpperCase();

  if (
    Object.prototype.hasOwnProperty.call(
      labels,
      normalized,
    )
  ) {
    return `${labels[normalized]} (${normalized})`;
  }

  return normalized || 'Unclassified';
}

function getRiskColor(
  level?: string,
): 'danger' | 'warning' | 'important' | 'success' | 'informative' {
  switch (level?.toLowerCase()) {
    case 'critical':
      return 'danger';

    case 'warning':
      return 'warning';

    case 'excess':
      return 'important';

    case 'normal':
    case 'healthy':
    case 'low':
      return 'success';

    default:
      return 'informative';
  }
}

function getQualityColor(
  result?: string,
): 'success' | 'warning' | 'danger' | 'informative' {
  switch (result?.toLowerCase()) {
    case 'pass':
      return 'success';

    case 'hold':
      return 'warning';

    case 'fail':
    case 'failed':
    case 'rejected':
      return 'danger';

    default:
      return 'informative';
  }
}

function getOrderColor(
  status?: string,
): 'success' | 'warning' | 'danger' | 'informative' {
  switch (status?.toLowerCase()) {
    case 'delayed':
    case 'cancelled':
      return 'danger';

    case 'pending':
    case 'in_transit':
      return 'warning';

    case 'received':
    case 'delivered':
    case 'completed':
      return 'success';

    default:
      return 'informative';
  }
}

function roundForecast(value?: number): number | null {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value)
  ) {
    return null;
  }

  return Math.round(value);
}

/* =========================================================
   COMPONENT
========================================================= */

export default function SkuDetailPanel({
  skuId,
}: SkuDetailPanelProps) {
  const styles = useStyles();

  const { lang } = useI18n();

  const { openSupplierDetail } = useDetailDrawer();

  const [data, setData] = useState<SkuDetail | null>(
    null,
  );

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(
    null,
  );

  /* =======================================================
     LOAD SKU DETAILS
  ======================================================= */

  useEffect(() => {
    const controller = new AbortController();

    async function loadSkuDetails() {
      setLoading(true);
      setError(null);
      setData(null);

      if (!skuId?.trim()) {
        setError('A valid SKU ID is required.');
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/skus/${encodeURIComponent(skuId)}/detail`,
          {
            method: 'GET',
            headers: getSessionHeader(),
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error(
              `SKU "${skuId}" not found. Check the SKU ID and try again.`,
            );
          }

          if (response.status === 401) {
            throw new Error(
              'Your session has expired. Please sign in again.',
            );
          }

          if (response.status === 403) {
            throw new Error(
              'You do not have permission to view this SKU.',
            );
          }

          throw new Error(
            `Unable to load SKU details (${response.status}).`,
          );
        }

        const result =
          (await response.json()) as SkuDetail;

        if (!result?.sku) {
          throw new Error('SKU details are unavailable.');
        }

        if (controller.signal.aborted) {
          return;
        }

        setData({
          sku: result.sku,

          inventory: result.inventory ?? null,

          forecasts: Array.isArray(result.forecasts)
            ? result.forecasts
            : [],

          alternatives: Array.isArray(result.alternatives)
            ? result.alternatives
            : [],

          quality_results: Array.isArray(
            result.quality_results,
          )
            ? result.quality_results
            : [],

          alerts: Array.isArray(result.alerts)
            ? result.alerts
            : [],

          purchase_orders: Array.isArray(
            result.purchase_orders,
          )
            ? result.purchase_orders
            : [],

          production_lines: Array.isArray(
            result.production_lines,
          )
            ? result.production_lines
            : [],
        });
      } catch (requestError: unknown) {
        if (controller.signal.aborted) {
          return;
        }

        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to load SKU details. Check your connection.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadSkuDetails();

    return () => {
      controller.abort();
    };
  }, [skuId]);

  /* =======================================================
     LOADING STATE
  ======================================================= */

  if (loading) {
    return (
      <div className={styles.loadingContainer}>
        <Spinner label="Loading SKU details..." />
      </div>
    );
  }

  /* =======================================================
     ERROR STATE
  ======================================================= */

  if (error || !data?.sku) {
    return (
      <div
        className={styles.errorContainer}
        role="alert"
      >
        <Text weight="semibold">
          {error ?? 'SKU not found.'}
        </Text>
      </div>
    );
  }

  /* =======================================================
     PREPARE DATA
  ======================================================= */

  const {
    sku,
    inventory,
    forecasts,
    alternatives,
    quality_results,
    alerts,
    purchase_orders,
    production_lines,
  } = data;

  const localizedName =
    lang === 'es'
      ? sku.name_es
      : lang === 'fr'
        ? sku.name_fr
        : sku.name;

  const abcClassification = formatClassification(
    sku.abc_class,
    ABC_LABELS,
  );

  const xyzClassification = formatClassification(
    sku.xyz_class,
    XYZ_LABELS,
  );

  const chartData = forecasts.map(forecast => ({
    week: (forecast.week ?? '').replace(/^\d{4}-/, ''),

    forecast: roundForecast(
      forecast.point_forecast,
    ),

    lower: roundForecast(
      forecast.lower_80,
    ),

    upper: roundForecast(
      forecast.upper_80,
    ),
  }));

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className={styles.root}>

      {/* SKU Header */}

      <div className={styles.header}>
        <Text size={400} weight="bold">
          {sku.name || 'Unknown SKU'}
        </Text>

        <Text
          size={200}
          className={styles.mutedText}
        >
          {sku.id} — {localizedName || sku.name}
        </Text>

        <div className={styles.badges}>
          <Badge
            appearance="filled"
            color="brand"
          >
            {sku.category || 'Uncategorized'}
          </Badge>

          <Badge appearance="outline">
            {sku.brand || 'Unknown Brand'}
          </Badge>

          <Badge appearance="outline">
            ABC: {abcClassification}
          </Badge>

          <Badge appearance="outline">
            XYZ: {xyzClassification}
          </Badge>

          {sku.active === true ? (
            <Badge color="success">
              Active
            </Badge>
          ) : sku.active === false ? (
            <Badge color="danger">
              Inactive
            </Badge>
          ) : (
            <Badge color="informative">
              Status Unknown
            </Badge>
          )}
        </div>
      </div>

      <Divider />

      {/* Inventory Position */}

      {inventory && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            Inventory Position
          </Text>

          <div className={styles.grid}>
            <div className={styles.metricCard}>
              <div className={styles.metricLabel}>
                Current Stock
              </div>

              <div className={styles.metricValue}>
                {formatNumber(inventory.current_stock)}
              </div>
            </div>

            <div className={styles.metricCard}>
              <div className={styles.metricLabel}>
                Available
              </div>

              <div className={styles.metricValue}>
                {formatNumber(inventory.available_stock)}
              </div>
            </div>

            <div className={styles.metricCard}>
              <div className={styles.metricLabel}>
                In Transit
              </div>

              <div className={styles.metricValue}>
                {formatNumber(inventory.in_transit)}
              </div>
            </div>

            <div className={styles.metricCard}>
              <div className={styles.metricLabel}>
                Days of Supply
              </div>

              <div className={styles.metricValue}>
                {formatNumber(inventory.days_of_supply)}
              </div>
            </div>

            <div className={styles.metricCard}>
              <div className={styles.metricLabel}>
                Batch Age
              </div>

              <div className={styles.metricValue}>
                {formatDays(inventory.batch_age_days)}
              </div>
            </div>

            <div className={styles.metricCard}>
              <div className={styles.metricLabel}>
                Shelf Life
              </div>

              <div className={styles.metricValue}>
                {formatPercentage(
                  inventory.cert_expiry_remaining_pct,
                )}
              </div>
            </div>
          </div>

          <Badge
            color={getRiskColor(inventory.risk_level)}
            size="small"
          >
            Risk: {inventory.risk_level || 'Unknown'}
          </Badge>
        </div>
      )}

      <Divider />

      {/* Forecast Chart */}

      {chartData.length > 0 && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            8-Week Forecast
          </Text>

          <div className={styles.chartContainer}>
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <AreaChart
                data={chartData}
                margin={{
                  top: 5,
                  right: 10,
                  left: 0,
                  bottom: 5,
                }}
              >
                <XAxis
                  dataKey="week"
                  tick={{ fontSize: 10 }}
                />

                <YAxis
                  tick={{ fontSize: 10 }}
                  width={40}
                />

                <Tooltip />

                <Area
                  type="monotone"
                  dataKey="upper"
                  name="Upper Forecast"
                  stroke="none"
                  fill="#c2eeda"
                  connectNulls={false}
                />

                <Area
                  type="monotone"
                  dataKey="lower"
                  name="Lower Forecast"
                  stroke="none"
                  fill={tokens.colorNeutralBackground1}
                  connectNulls={false}
                />

                <Area
                  type="monotone"
                  dataKey="forecast"
                  name="Demand Forecast"
                  stroke="#2D915C"
                  fill="#8AD6B2"
                  fillOpacity={0.4}
                  strokeWidth={2}
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <Divider />

      {/* Alternative Suppliers */}

      {alternatives.length > 0 && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            Alternative Suppliers
          </Text>

          {alternatives.map((alternative, index) => (
            <div
              key={`${alternative.supplier_id}-${index}`}
              className={styles.altRow}
            >
              <div>
                <button
                  type="button"
                  className={styles.supplierLink}
                  disabled={!alternative.supplier_id}
                  onClick={() => {
                    if (alternative.supplier_id) {
                      openSupplierDetail(
                        alternative.supplier_id,
                      );
                    }
                  }}
                >
                  {alternative.supplier_name ||
                    'Unknown Supplier'}
                </button>

                <Text
                  size={100}
                  style={{
                    display: 'block',
                    color: tokens.colorNeutralForeground3,
                  }}
                >
                  {alternative.notes || ''}
                </Text>
              </div>

              <div className={styles.rightAligned}>
                <Text size={100}>
                  {formatDays(alternative.lead_time_days)}
                  {' | '}
                  {formatPremium(
                    alternative.unit_cost_premium_pct,
                  )}
                </Text>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Purchase Orders */}

      {purchase_orders.length > 0 && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            Active Purchase Orders
          </Text>

          {purchase_orders.map(order => (
            <div
              key={order.id}
              className={styles.poRow}
            >
              <Text size={200}>
                {order.id}
                {' — '}
                {order.supplier_name || 'Unknown Supplier'}
              </Text>

              <div>
                <Badge
                  size="small"
                  appearance="outline"
                  color={getOrderColor(order.status)}
                >
                  {order.status || 'Unknown'}
                </Badge>

                <Text size={200}>
                  {' '}
                  {formatNumber(order.qty)} units
                </Text>
              </div>
            </div>
          ))}
        </div>
      )}

      <Divider />

      {/* Quality and Compliance */}

      {quality_results.length > 0 && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            Quality & Compliance
          </Text>

          {quality_results
            .slice(0, 4)
            .map((quality, index) => (
              <div
                key={`${quality.batch_id ?? 'batch'}-${index}`}
                className={styles.qualityRow}
              >
                <Text size={200}>
                  {quality.batch_id || 'Unknown Batch'}
                  {' ('}
                  {quality.test_date || 'Date unavailable'}
                  {')'}
                </Text>

                <Badge
                  size="small"
                  color={getQualityColor(
                    quality.overall_result,
                  )}
                >
                  {quality.overall_result || 'Unknown'}
                </Badge>
              </div>
            ))}
        </div>
      )}

      {/* Active Alerts */}

      {alerts.length > 0 && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            Active Alerts
          </Text>

          {alerts.map(alert => (
            <div
              key={alert.id}
              className={styles.alertCard}
            >
              <Text size={200} weight="semibold">
                {alert.title || 'Inventory Alert'}
              </Text>

              <Text
                size={200}
                style={{
                  display: 'block',
                  color: tokens.colorNeutralForeground3,
                }}
              >
                {alert.description || ''}
              </Text>
            </div>
          ))}
        </div>
      )}

      {/* Production Lines */}

      {production_lines.length > 0 && (
        <div className={styles.section}>
          <Text
            weight="semibold"
            className={styles.sectionTitle}
          >
            Production
          </Text>

          {production_lines.map(line => (
            <div
              key={line.id}
              className={styles.poRow}
            >
              <Text size={200}>
                {line.line_name || 'Unknown Line'}
                {' ('}
                {line.plant || 'Unknown Plant'}
                {')'}
              </Text>

              <Text size={200}>
                {formatPercentage(
                  line.current_utilization_pct,
                )}{' '}
                util
              </Text>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
