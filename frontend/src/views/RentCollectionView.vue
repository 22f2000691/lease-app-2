<template>
  <div class="rent-view animate-fade-in">
    <div class="card-glass rent-card">
      <div class="card-toolbar">
        <div>
          <h2>Monthly Rent Collection</h2>
          <p>
            {{
              store.rentViewMode === 'single'
                ? 'Generate, monitor, and record monthly rental disbursements from commercial tenants'
                : 'View cumulative rent totals per tenant across any custom month range'
            }}
          </p>
        </div>

        <div class="mode-toggle" role="tablist" aria-label="Rent view mode">
          <button
            type="button"
            role="tab"
            class="mode-btn"
            :class="{ active: store.rentViewMode === 'single' }"
            :aria-selected="store.rentViewMode === 'single'"
            @click="switchMode('single')"
          >
            Single Month
          </button>
          <button
            type="button"
            role="tab"
            class="mode-btn"
            :class="{ active: store.rentViewMode === 'range' }"
            :aria-selected="store.rentViewMode === 'range'"
            @click="switchMode('range')"
          >
            Custom Duration
          </button>
        </div>
      </div>

      <!-- ================= SINGLE MONTH MODE ================= -->
      <template v-if="store.rentViewMode === 'single'">
        <div class="month-actions single-actions">
          <div class="month-picker-wrap">
            <Calendar :size="16" class="calendar-icon" />
            <input
              v-model="store.selectedMonth"
              type="month"
              class="month-input"
              @change="handleMonthChange"
            />
          </div>
          <button
            class="btn btn-primary"
            :disabled="store.loading.action"
            @click="store.generateMonthlyRents()"
          >
            <Sparkles :size="16" />
            <span>{{ store.loading.action ? 'Generating...' : 'Generate Month Invoices' }}</span>
          </button>
        </div>

        <!-- Month Summary Bar -->
        <div class="month-metrics card-glass">
          <div class="metric-block">
            <span class="m-label">Invoices</span>
            <strong class="m-val">{{ store.rents.length }} Total</strong>
          </div>
          <div class="metric-divider"></div>
          <div class="metric-block">
            <span class="m-label">Total Due</span>
            <strong class="m-val text-primary">{{ formatMoney(totalDue) }}</strong>
          </div>
          <div class="metric-divider"></div>
          <div class="metric-block">
            <span class="m-label">Collected</span>
            <strong class="m-val text-emerald">{{ formatMoney(totalCollected) }}</strong>
          </div>
          <div class="metric-divider"></div>
          <div class="metric-block">
            <span class="m-label">Pending / Overdue</span>
            <strong class="m-val text-amber">{{ formatMoney(totalPending) }}</strong>
          </div>
        </div>

        <!-- Desktop Invoices Table -->
        <div class="table-container desktop-table">
          <table class="modern-table">
            <thead>
              <tr>
                <th>Tenant</th>
                <th>Property / Unit</th>
                <th>Monthly Rent</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Payment Date</th>
                <th style="text-align: right;">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in store.rents" :key="r.id">
                <td>
                  <div class="tenant-cell">
                    <strong>{{ r.lease?.tenant_name || 'Tenant' }}</strong>
                    <span v-if="r.lease?.tenant_mobile" class="sub-text">{{ r.lease.tenant_mobile }}</span>
                  </div>
                </td>
                <td>
                  <strong>{{ r.lease?.property?.name || 'Property' }}</strong>
                  <span class="sub-text">{{ r.lease?.shop_name || 'Shop' }}</span>
                </td>
                <td>
                  <strong class="rent-val">{{ formatMoney(r.amount) }}</strong>
                </td>
                <td>
                  <span :class="{ 'overdue-date': r.status === 'Overdue' }">
                    {{ formatDate(r.due_date) }}
                  </span>
                </td>
                <td>
                  <span class="badge" :class="getBadgeClass(r.status)">
                    {{ r.status }}
                  </span>
                </td>
                <td>
                  <span v-if="r.paid_date" class="paid-date-chip">
                    ✓ {{ formatDate(r.paid_date) }}
                  </span>
                  <span v-else class="text-muted">-</span>
                </td>
                <td style="text-align: right;">
                  <button
                    v-if="r.status === 'Paid'"
                    class="btn btn-sm btn-light"
                    @click="store.toggleRentStatus(r)"
                  >
                    <RotateCcw :size="13" />
                    <span>Undo Payment</span>
                  </button>
                  <button
                    v-else
                    class="btn btn-sm btn-primary"
                    @click="store.toggleRentStatus(r)"
                  >
                    <CheckCircle2 :size="14" />
                    <span>Mark Paid</span>
                  </button>
                </td>
              </tr>
              <tr v-if="store.rents.length === 0">
                <td colspan="7" class="empty-state">
                  <Receipt :size="32" class="empty-icon" />
                  <p>No rent invoices recorded for {{ formatMonthLabel(store.selectedMonth) }}.</p>
                  <button class="btn btn-sm btn-primary mt-2" @click="store.generateMonthlyRents()">
                    Generate Current Lease Rent Now
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Mobile Touch-friendly Rent Cards -->
        <div class="mobile-card-list">
          <div v-for="r in store.rents" :key="r.id" class="mobile-rent-card card-glass">
            <div class="mrc-header">
              <div>
                <strong class="mrc-tenant">{{ r.lease?.tenant_name || 'Tenant' }}</strong>
                <div class="mrc-sub">{{ r.lease?.property?.name || 'Property' }} • {{ r.lease?.shop_name || 'Unit' }}</div>
              </div>
              <span class="badge" :class="getBadgeClass(r.status)">{{ r.status }}</span>
            </div>

            <div class="mrc-body">
              <div class="mrc-row">
                <span class="mrc-label">Amount Due:</span>
                <strong class="mrc-amount">{{ formatMoney(r.amount) }}</strong>
              </div>
              <div class="mrc-row">
                <span class="mrc-label">Due Date:</span>
                <span :class="{ 'overdue-date': r.status === 'Overdue' }">{{ formatDate(r.due_date) }}</span>
              </div>
              <div v-if="r.paid_date" class="mrc-row">
                <span class="mrc-label">Settled On:</span>
                <span class="paid-date-chip">✓ {{ formatDate(r.paid_date) }}</span>
              </div>
              <div v-if="r.lease?.tenant_mobile" class="mrc-row">
                <span class="mrc-label">Tenant Phone:</span>
                <a :href="'tel:' + r.lease.tenant_mobile" class="mrc-phone">{{ r.lease.tenant_mobile }}</a>
              </div>
            </div>

            <div class="mrc-actions">
              <button
                v-if="r.status === 'Paid'"
                class="btn btn-sm btn-light mrc-action-btn"
                @click="store.toggleRentStatus(r)"
              >
                <RotateCcw :size="14" />
                <span>Undo Payment</span>
              </button>
              <button
                v-else
                class="btn btn-sm btn-primary mrc-action-btn"
                @click="store.toggleRentStatus(r)"
              >
                <CheckCircle2 :size="15" />
                <span>Mark Rent as Paid</span>
              </button>
            </div>
          </div>

          <div v-if="store.rents.length === 0" class="empty-state">
            <Receipt :size="32" class="empty-icon" />
            <p>No rent invoices recorded for {{ formatMonthLabel(store.selectedMonth) }}.</p>
            <button class="btn btn-sm btn-primary mt-2" @click="store.generateMonthlyRents()">
              Generate Current Lease Rent Now
            </button>
          </div>
        </div>
      </template>

      <!-- ================= CUSTOM DURATION MODE ================= -->
      <template v-else>
        <div class="range-controls">
          <div class="range-pickers">
            <div class="range-field">
              <label for="rangeFrom">From</label>
              <div class="month-picker-wrap">
                <Calendar :size="15" class="calendar-icon" />
                <input
                  id="rangeFrom"
                  v-model="store.rangeFrom"
                  type="month"
                  class="month-input"
                  @change="handleRangeChange"
                />
              </div>
            </div>

            <span class="range-arrow">→</span>

            <div class="range-field">
              <label for="rangeTo">To</label>
              <div class="month-picker-wrap">
                <Calendar :size="15" class="calendar-icon" />
                <input
                  id="rangeTo"
                  v-model="store.rangeTo"
                  type="month"
                  class="month-input"
                  @change="handleRangeChange"
                />
              </div>
            </div>
          </div>

          <div class="range-right-actions">
            <div class="preset-chips">
              <button type="button" class="preset-btn" @click="applyPreset('3m')">Last 3M</button>
              <button type="button" class="preset-btn" @click="applyPreset('6m')">Last 6M</button>
              <button type="button" class="preset-btn" @click="applyPreset('ytd')">This Year</button>
            </div>

            <button
              class="btn btn-primary"
              :disabled="store.loading.action || !!rangeError"
              @click="store.generateRangeRents()"
            >
              <Sparkles :size="15" />
              <span>{{ store.loading.action ? 'Generating...' : 'Generate Missing Invoices' }}</span>
            </button>
          </div>
        </div>

        <div v-if="rangeError" class="range-error-banner">
          ⚠️ {{ rangeError }}
        </div>

        <template v-else>
          <!-- Filter Bar -->
          <div class="range-filter-bar">
            <div class="search-box">
              <Search :size="15" class="search-icon" />
              <input
                v-model="tenantSearch"
                type="text"
                class="search-input"
                placeholder="Filter by tenant, property, or shop unit..."
              />
            </div>
            <span class="range-label-pill">
              {{ formatMonthLabel(store.rangeFrom) }} – {{ formatMonthLabel(store.rangeTo) }}
              ({{ durationMonthCount }} {{ durationMonthCount === 1 ? 'Month' : 'Months' }})
            </span>
          </div>

          <!-- Cumulative Summary Bar -->
          <div class="month-metrics card-glass">
            <div class="metric-block">
              <span class="m-label">Tenants / Invoices</span>
              <strong class="m-val">{{ filteredSummaries.length }} · {{ rangeTotals.invoiceCount }}</strong>
            </div>
            <div class="metric-divider"></div>
            <div class="metric-block">
              <span class="m-label">Cumulative Due</span>
              <strong class="m-val text-primary">{{ formatMoney(rangeTotals.totalDue) }}</strong>
            </div>
            <div class="metric-divider"></div>
            <div class="metric-block">
              <span class="m-label">Collected ({{ rangeCollectionPercent }}%)</span>
              <strong class="m-val text-emerald">{{ formatMoney(rangeTotals.totalCollected) }}</strong>
            </div>
            <div class="metric-divider"></div>
            <div class="metric-block">
              <span class="m-label">Balance Due</span>
              <strong class="m-val" :class="rangeTotals.overdueCount > 0 ? 'text-rose' : 'text-amber'">
                {{ formatMoney(rangeTotals.totalBalance) }}
              </strong>
              <small v-if="rangeTotals.overdueCount > 0" class="metric-sub-alert">
                {{ rangeTotals.overdueCount }} overdue invoice{{ rangeTotals.overdueCount === 1 ? '' : 's' }}
              </small>
            </div>
          </div>

          <!-- Desktop Cumulative Summary Table -->
          <div class="table-container desktop-table">
            <table class="modern-table cumulative-table">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Property / Unit</th>
                  <th>Paid / Total Invoices</th>
                  <th style="text-align: right;">Cumulative Due</th>
                  <th style="text-align: right;">Collected</th>
                  <th style="text-align: right;">Balance Due</th>
                  <th style="text-align: right;">Breakdown</th>
                </tr>
              </thead>
              <tbody>
                <template v-for="t in filteredSummaries" :key="t.leaseId">
                  <tr class="summary-row" :class="{ expanded: expandedLeaseIds.has(t.leaseId) }" @click="toggleExpand(t.leaseId)">
                    <td>
                      <div class="tenant-cell">
                        <strong>{{ t.tenantName }}</strong>
                        <span v-if="t.tenantMobile" class="sub-text">{{ t.tenantMobile }}</span>
                      </div>
                    </td>
                    <td>
                      <strong>{{ t.propertyName }}</strong>
                      <span class="sub-text">{{ t.shopName }}</span>
                    </td>
                    <td>
                      <div class="invoice-progress-cell">
                        <span class="badge" :class="getTenantSummaryBadge(t)">
                          {{ t.paidCount }} / {{ t.invoiceCount }} Paid
                        </span>
                        <span v-if="t.overdueCount > 0" class="overdue-chip">
                          {{ t.overdueCount }} overdue
                        </span>
                      </div>
                    </td>
                    <td style="text-align: right;">
                      <strong class="rent-val">{{ formatMoney(t.totalDue) }}</strong>
                    </td>
                    <td style="text-align: right;">
                      <strong class="text-emerald">{{ formatMoney(t.totalPaid) }}</strong>
                    </td>
                    <td style="text-align: right;">
                      <strong :class="t.balanceDue > 0 ? (t.overdueCount > 0 ? 'text-rose' : 'text-amber') : 'text-muted'">
                        {{ formatMoney(t.balanceDue) }}
                      </strong>
                    </td>
                    <td style="text-align: right;" @click.stop>
                      <button
                        type="button"
                        class="btn btn-sm btn-light"
                        @click="toggleExpand(t.leaseId)"
                      >
                        <ChevronUp v-if="expandedLeaseIds.has(t.leaseId)" :size="14" />
                        <ChevronDown v-else :size="14" />
                        <span>{{ expandedLeaseIds.has(t.leaseId) ? 'Hide' : 'Details' }}</span>
                      </button>
                    </td>
                  </tr>

                  <!-- Expanded Monthly Breakdown -->
                  <tr v-if="expandedLeaseIds.has(t.leaseId)" class="detail-row">
                    <td colspan="7" class="detail-cell">
                      <div class="breakdown-wrap">
                        <div class="breakdown-header">
                          Monthly Breakdown — {{ t.tenantName }} ({{ t.shopName }})
                        </div>
                        <table class="inner-table">
                          <thead>
                            <tr>
                              <th>Month</th>
                              <th>Rent Amount</th>
                              <th>Due Date</th>
                              <th>Status</th>
                              <th>Paid Date</th>
                              <th style="text-align: right;">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr v-for="inv in t.records" :key="inv.id">
                              <td><strong>{{ formatMonthLabel(inv.month) }}</strong></td>
                              <td>{{ formatMoney(inv.amount) }}</td>
                              <td>
                                <span :class="{ 'overdue-date': inv.status === 'Overdue' }">
                                  {{ formatDate(inv.due_date) }}
                                </span>
                              </td>
                              <td>
                                <span class="badge" :class="getBadgeClass(inv.status)">{{ inv.status }}</span>
                              </td>
                              <td>
                                <span v-if="inv.paid_date" class="paid-date-chip">✓ {{ formatDate(inv.paid_date) }}</span>
                                <span v-else class="text-muted">-</span>
                              </td>
                              <td style="text-align: right;">
                                <button
                                  v-if="inv.status === 'Paid'"
                                  class="btn btn-sm btn-light"
                                  @click="store.toggleRentStatus(inv)"
                                >
                                  <RotateCcw :size="12" />
                                  <span>Undo</span>
                                </button>
                                <button
                                  v-else
                                  class="btn btn-sm btn-primary"
                                  @click="store.toggleRentStatus(inv)"
                                >
                                  <CheckCircle2 :size="13" />
                                  <span>Mark Paid</span>
                                </button>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </td>
                  </tr>
                </template>

                <tr v-if="filteredSummaries.length === 0">
                  <td colspan="7" class="empty-state">
                    <Receipt :size="32" class="empty-icon" />
                    <p>
                      {{
                        store.rangeRents.length === 0
                          ? `No rent invoices found between ${formatMonthLabel(store.rangeFrom)} and ${formatMonthLabel(store.rangeTo)}.`
                          : 'No tenants match your search filter.'
                      }}
                    </p>
                    <button
                      v-if="store.rangeRents.length === 0"
                      class="btn btn-sm btn-primary mt-2"
                      @click="store.generateRangeRents()"
                    >
                      Generate Missing Invoices
                    </button>
                  </td>
                </tr>
              </tbody>

              <tfoot v-if="filteredSummaries.length > 0">
                <tr class="grand-total-row">
                  <td colspan="2"><strong>Grand Total ({{ filteredSummaries.length }} Tenants)</strong></td>
                  <td><strong>{{ rangeTotals.paidCount }} / {{ rangeTotals.invoiceCount }} Paid</strong></td>
                  <td style="text-align: right;"><strong>{{ formatMoney(rangeTotals.totalDue) }}</strong></td>
                  <td style="text-align: right;"><strong class="text-emerald">{{ formatMoney(rangeTotals.totalCollected) }}</strong></td>
                  <td style="text-align: right;">
                    <strong :class="rangeTotals.totalBalance > 0 ? 'text-rose' : 'text-muted'">
                      {{ formatMoney(rangeTotals.totalBalance) }}
                    </strong>
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <!-- Mobile Cumulative Tenant Cards -->
          <div class="mobile-card-list">
            <div v-for="t in filteredSummaries" :key="t.leaseId" class="mobile-rent-card card-glass">
              <div class="mrc-header">
                <div>
                  <strong class="mrc-tenant">{{ t.tenantName }}</strong>
                  <div class="mrc-sub">{{ t.propertyName }} • {{ t.shopName }}</div>
                </div>
                <span class="badge" :class="getTenantSummaryBadge(t)">
                  {{ t.paidCount }}/{{ t.invoiceCount }} Paid
                </span>
              </div>

              <div class="mrc-body">
                <div class="mrc-row">
                  <span class="mrc-label">Cumulative Due:</span>
                  <strong class="mrc-amount">{{ formatMoney(t.totalDue) }}</strong>
                </div>
                <div class="mrc-row">
                  <span class="mrc-label">Collected:</span>
                  <strong class="text-emerald">{{ formatMoney(t.totalPaid) }}</strong>
                </div>
                <div class="mrc-row">
                  <span class="mrc-label">Balance Due:</span>
                  <strong :class="t.balanceDue > 0 ? (t.overdueCount > 0 ? 'text-rose' : 'text-amber') : 'text-muted'">
                    {{ formatMoney(t.balanceDue) }}
                  </strong>
                </div>
                <div v-if="t.overdueCount > 0" class="mrc-row">
                  <span class="mrc-label">Overdue:</span>
                  <span class="overdue-chip">{{ t.overdueCount }} invoice{{ t.overdueCount === 1 ? '' : 's' }}</span>
                </div>
              </div>

              <button
                type="button"
                class="btn btn-sm btn-light mrc-action-btn"
                @click="toggleExpand(t.leaseId)"
              >
                <ChevronUp v-if="expandedLeaseIds.has(t.leaseId)" :size="15" />
                <ChevronDown v-else :size="15" />
                <span>{{ expandedLeaseIds.has(t.leaseId) ? 'Hide Monthly Breakdown' : 'View Monthly Breakdown' }}</span>
              </button>

              <div v-if="expandedLeaseIds.has(t.leaseId)" class="mobile-breakdown">
                <div v-for="inv in t.records" :key="inv.id" class="mb-item">
                  <div class="mb-top">
                    <strong>{{ formatMonthLabel(inv.month) }}</strong>
                    <span class="badge" :class="getBadgeClass(inv.status)">{{ inv.status }}</span>
                  </div>
                  <div class="mb-mid">
                    <strong>{{ formatMoney(inv.amount) }}</strong>
                    <span class="sub-text" :class="{ 'overdue-date': inv.status === 'Overdue' }">
                      Due {{ formatDate(inv.due_date) }}
                    </span>
                  </div>
                  <div v-if="inv.paid_date" class="paid-date-chip mb-paid">
                    ✓ Paid {{ formatDate(inv.paid_date) }}
                  </div>
                  <button
                    v-if="inv.status === 'Paid'"
                    class="btn btn-sm btn-light mb-btn"
                    @click="store.toggleRentStatus(inv)"
                  >
                    <RotateCcw :size="13" />
                    <span>Undo</span>
                  </button>
                  <button
                    v-else
                    class="btn btn-sm btn-primary mb-btn"
                    @click="store.toggleRentStatus(inv)"
                  >
                    <CheckCircle2 :size="14" />
                    <span>Mark Paid</span>
                  </button>
                </div>
              </div>
            </div>

            <div v-if="filteredSummaries.length === 0" class="empty-state">
              <Receipt :size="32" class="empty-icon" />
              <p>
                {{
                  store.rangeRents.length === 0
                    ? `No rent invoices found between ${formatMonthLabel(store.rangeFrom)} and ${formatMonthLabel(store.rangeTo)}.`
                    : 'No tenants match your search filter.'
                }}
              </p>
              <button
                v-if="store.rangeRents.length === 0"
                class="btn btn-sm btn-primary mt-2"
                @click="store.generateRangeRents()"
              >
                Generate Missing Invoices
              </button>
            </div>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useLeaseStore } from '../stores/leaseStore';
import { RentRecord } from '../types';
import {
  formatMoney,
  formatDate,
  formatMonthLabel,
  getCurrentMonthISO,
  shiftMonthISO,
  countMonthsInclusive
} from '../utils/formatters';
import {
  Calendar,
  Sparkles,
  Receipt,
  CheckCircle2,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronUp
} from 'lucide-vue-next';

interface TenantCumulativeSummary {
  leaseId: string;
  tenantName: string;
  tenantMobile?: string | null;
  propertyName: string;
  shopName: string;
  invoiceCount: number;
  paidCount: number;
  pendingCount: number;
  overdueCount: number;
  totalDue: number;
  totalPaid: number;
  balanceDue: number;
  records: RentRecord[];
}

const store = useLeaseStore();
const tenantSearch = ref('');
const expandedLeaseIds = ref<Set<string>>(new Set());

onMounted(async () => {
  await store.loadProperties();
  await store.loadLeases();
  if (store.rentViewMode === 'range') {
    await store.loadRentsRange();
  } else {
    await store.loadRents();
  }
});

async function switchMode(mode: 'single' | 'range') {
  store.rentViewMode = mode;
  if (mode === 'range') {
    await store.loadRentsRange();
  } else {
    await store.loadRents();
  }
}

function handleMonthChange() {
  store.loadRents(store.selectedMonth);
}

function handleRangeChange() {
  if (!rangeError.value) {
    store.loadRentsRange(store.rangeFrom, store.rangeTo);
  }
}

function applyPreset(preset: '3m' | '6m' | 'ytd') {
  const now = getCurrentMonthISO();
  if (preset === '3m') {
    store.rangeFrom = shiftMonthISO(now, -2);
    store.rangeTo = now;
  } else if (preset === '6m') {
    store.rangeFrom = shiftMonthISO(now, -5);
    store.rangeTo = now;
  } else {
    store.rangeFrom = `${now.slice(0, 4)}-01`;
    store.rangeTo = now;
  }
  handleRangeChange();
}

function toggleExpand(leaseId: string) {
  const next = new Set(expandedLeaseIds.value);
  if (next.has(leaseId)) {
    next.delete(leaseId);
  } else {
    next.add(leaseId);
  }
  expandedLeaseIds.value = next;
}

const rangeError = computed(() => {
  if (!store.rangeFrom || !store.rangeTo) return 'Please select both start and end months.';
  if (store.rangeFrom > store.rangeTo) return 'Start month cannot be after end month.';
  if (countMonthsInclusive(store.rangeFrom, store.rangeTo) > 24) {
    return 'Custom duration cannot exceed 24 months.';
  }
  return '';
});

const durationMonthCount = computed(() =>
  countMonthsInclusive(store.rangeFrom, store.rangeTo)
);

// Single month totals
const totalDue = computed(() =>
  store.rents.reduce((acc, r) => acc + Number(r.amount || 0), 0)
);

const totalCollected = computed(() =>
  store.rents
    .filter(r => r.status === 'Paid')
    .reduce((acc, r) => acc + Number(r.amount || 0), 0)
);

const totalPending = computed(() =>
  store.rents
    .filter(r => r.status !== 'Paid')
    .reduce((acc, r) => acc + Number(r.amount || 0), 0)
);

// Custom duration tenant cumulative grouping
const tenantSummaries = computed<TenantCumulativeSummary[]>(() => {
  const map = new Map<string, TenantCumulativeSummary>();

  for (const r of store.rangeRents) {
    const key = r.lease_id;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        leaseId: key,
        tenantName: r.lease?.tenant_name || 'Tenant',
        tenantMobile: r.lease?.tenant_mobile || null,
        propertyName: r.lease?.property?.name || 'Property',
        shopName: r.lease?.shop_name || 'Shop',
        invoiceCount: 0,
        paidCount: 0,
        pendingCount: 0,
        overdueCount: 0,
        totalDue: 0,
        totalPaid: 0,
        balanceDue: 0,
        records: []
      };
      map.set(key, entry);
    }

    const amt = Number(r.amount || 0);
    entry.invoiceCount += 1;
    entry.totalDue += amt;
    if (r.status === 'Paid') {
      entry.paidCount += 1;
      entry.totalPaid += amt;
    } else if (r.status === 'Overdue') {
      entry.overdueCount += 1;
      entry.balanceDue += amt;
    } else {
      entry.pendingCount += 1;
      entry.balanceDue += amt;
    }
    entry.records.push(r);
  }

  const list = Array.from(map.values()).map((entry) => ({
    ...entry,
    totalDue: Math.round(entry.totalDue * 100) / 100,
    totalPaid: Math.round(entry.totalPaid * 100) / 100,
    balanceDue: Math.round(entry.balanceDue * 100) / 100,
    records: entry.records.sort((a, b) => a.month.localeCompare(b.month))
  }));

  // Show tenants with balance due first, then alphabetically
  return list.sort((a, b) => b.balanceDue - a.balanceDue || a.tenantName.localeCompare(b.tenantName));
});

const filteredSummaries = computed(() => {
  const q = tenantSearch.value.trim().toLowerCase();
  if (!q) return tenantSummaries.value;
  return tenantSummaries.value.filter(t =>
    t.tenantName.toLowerCase().includes(q) ||
    t.propertyName.toLowerCase().includes(q) ||
    t.shopName.toLowerCase().includes(q) ||
    (t.tenantMobile && t.tenantMobile.includes(q))
  );
});

const rangeTotals = computed(() => {
  return filteredSummaries.value.reduce(
    (acc, t) => {
      acc.invoiceCount += t.invoiceCount;
      acc.paidCount += t.paidCount;
      acc.overdueCount += t.overdueCount;
      acc.totalDue += t.totalDue;
      acc.totalCollected += t.totalPaid;
      acc.totalBalance += t.balanceDue;
      return acc;
    },
    { invoiceCount: 0, paidCount: 0, overdueCount: 0, totalDue: 0, totalCollected: 0, totalBalance: 0 }
  );
});

const rangeCollectionPercent = computed(() => {
  if (!rangeTotals.value.totalDue) return 0;
  return Math.round((rangeTotals.value.totalCollected / rangeTotals.value.totalDue) * 100);
});

function getBadgeClass(status: string) {
  if (status === 'Paid') return 'badge-paid';
  if (status === 'Overdue') return 'badge-overdue';
  return 'badge-pending';
}

function getTenantSummaryBadge(t: TenantCumulativeSummary) {
  if (t.invoiceCount > 0 && t.paidCount === t.invoiceCount) return 'badge-paid';
  if (t.overdueCount > 0) return 'badge-overdue';
  return 'badge-pending';
}
</script>

<style scoped>
.rent-card {
  padding: 24px;
}

.card-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 18px;
}

.card-toolbar h2 {
  font-size: 19px;
  font-weight: 800;
  color: var(--text-main);
}

.card-toolbar p {
  font-size: 13px;
  color: var(--text-muted);
  margin-top: 3px;
}

/* Mode Toggle */
.mode-toggle {
  display: inline-flex;
  background: #f1f5f9;
  padding: 4px;
  border-radius: var(--radius-md);
  gap: 4px;
}

.mode-btn {
  border: none;
  background: transparent;
  padding: 8px 14px;
  border-radius: var(--radius-sm);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--transition-fast);
}

.mode-btn.active {
  background: #ffffff;
  color: var(--primary);
  box-shadow: var(--shadow-sm);
}

.month-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.single-actions {
  justify-content: flex-end;
  margin-bottom: 18px;
}

.month-picker-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.calendar-icon {
  position: absolute;
  left: 12px;
  color: var(--text-muted);
  pointer-events: none;
}

.month-input {
  padding: 8px 12px 8px 36px;
  border: 1.5px solid var(--border-light);
  border-radius: var(--radius-md);
  font-family: var(--font-sans);
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-main);
  background: #ffffff;
  outline: none;
}
.month-input:focus {
  border-color: var(--primary);
}

/* Custom Range Controls */
.range-controls {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  background: #f8fafc;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  margin-bottom: 16px;
}

.range-pickers {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}

.range-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.range-field label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.range-arrow {
  color: var(--text-muted);
  font-weight: 700;
  padding-bottom: 10px;
}

.range-right-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.preset-chips {
  display: flex;
  gap: 6px;
}

.preset-btn {
  padding: 7px 11px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-light);
  background: #ffffff;
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-main);
  cursor: pointer;
  transition: all var(--transition-fast);
}
.preset-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
  background: var(--primary-subtle);
}

.range-error-banner {
  background: var(--rose-bg);
  border: 1px solid var(--rose-border);
  color: var(--rose-text);
  border-radius: var(--radius-md);
  padding: 12px 16px;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 16px;
}

.range-filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.search-box {
  position: relative;
  flex: 1;
  min-width: 220px;
  max-width: 360px;
}

.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}

.search-input {
  width: 100%;
  padding: 8px 12px 8px 36px;
  border: 1.5px solid var(--border-light);
  border-radius: var(--radius-md);
  font-family: var(--font-sans);
  font-size: 13px;
  color: var(--text-main);
  background: #ffffff;
  outline: none;
}
.search-input:focus {
  border-color: var(--primary);
}

.range-label-pill {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--primary);
  background: var(--primary-subtle);
  border: 1px solid var(--primary-border);
  padding: 6px 12px;
  border-radius: var(--radius-full);
}

.month-metrics {
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding: 16px 24px;
  background: #f8fafc;
  margin-bottom: 24px;
  flex-wrap: wrap;
  gap: 16px;
}

.metric-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.metric-divider {
  width: 1px;
  height: 36px;
  background: var(--border-light);
}

.m-label {
  font-size: 11.5px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--text-muted);
  letter-spacing: 0.04em;
}

.m-val {
  font-size: 17px;
  font-weight: 800;
}

.metric-sub-alert {
  font-size: 11px;
  font-weight: 600;
  color: var(--rose-text);
}

.text-primary { color: var(--primary); }
.text-emerald { color: var(--emerald-text); }
.text-amber { color: var(--amber-text); }
.text-rose { color: var(--rose-text); }

.tenant-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sub-text {
  font-size: 12px;
  color: var(--text-muted);
}

.rent-val {
  font-size: 14.5px;
  color: var(--text-main);
}

.overdue-date {
  color: var(--rose-text);
  font-weight: 700;
}

.paid-date-chip {
  font-size: 12px;
  color: var(--emerald-text);
  font-weight: 600;
}

.invoice-progress-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.overdue-chip {
  font-size: 11px;
  font-weight: 700;
  color: var(--rose-text);
  background: var(--rose-bg);
  border: 1px solid var(--rose-border);
  padding: 2px 8px;
  border-radius: var(--radius-full);
}

/* Expandable Cumulative Rows */
.summary-row {
  cursor: pointer;
}
.summary-row.expanded td {
  background: #f8fafc;
}

.detail-cell {
  padding: 0 !important;
  background: #f8fafc;
}

.breakdown-wrap {
  padding: 14px 18px 18px;
  border-top: 1px dashed var(--border-light);
}

.breakdown-header {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  margin-bottom: 10px;
}

.inner-table {
  width: 100%;
  border-collapse: collapse;
  background: #ffffff;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-sm);
  overflow: hidden;
  font-size: 13px;
}
.inner-table th {
  background: #f1f5f9 !important;
  padding: 9px 12px !important;
  font-size: 11px !important;
}
.inner-table td {
  padding: 10px 12px !important;
}

.grand-total-row td {
  background: #f1f5f9;
  border-top: 2px solid var(--border-light);
  padding: 14px 18px;
  font-size: 14px;
}

.empty-state {
  text-align: center;
  padding: 48px 16px;
  color: var(--text-muted);
}

.empty-icon {
  margin-bottom: 8px;
  color: var(--text-subtle);
}

.mt-2 {
  margin-top: 12px;
}

/* Mobile Rent Card Styles */
.mobile-rent-card {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-light);
}

.mrc-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.mrc-tenant {
  font-size: 15px;
  color: var(--text-main);
  display: block;
}

.mrc-sub {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.mrc-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: #f8fafc;
  padding: 12px;
  border-radius: var(--radius-sm);
  font-size: 13px;
}

.mrc-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
}

.mrc-label {
  font-size: 11px;
  color: var(--text-muted);
  text-transform: uppercase;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.mrc-amount {
  font-size: 16px;
  color: var(--text-main);
  font-weight: 800;
}

.mrc-phone {
  color: var(--primary);
  text-decoration: none;
  font-weight: 600;
}
.mrc-phone:hover {
  text-decoration: underline;
}

.mrc-actions {
  display: flex;
}

.mrc-action-btn {
  width: 100%;
  min-height: 42px;
}

.mobile-breakdown {
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-top: 1px dashed var(--border-light);
  padding-top: 12px;
}

.mb-item {
  background: #f8fafc;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mb-top,
.mb-mid {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.mb-paid {
  font-size: 11.5px;
}

.mb-btn {
  width: 100%;
  margin-top: 4px;
}

@media (max-width: 640px) {
  .rent-card {
    padding: 16px;
  }
  .card-toolbar {
    flex-direction: column;
    align-items: stretch;
  }
  .mode-toggle {
    display: grid;
    grid-template-columns: 1fr 1fr;
    width: 100%;
  }
  .month-actions,
  .single-actions {
    flex-direction: column;
    align-items: stretch;
    width: 100%;
  }
  .month-picker-wrap,
  .month-input,
  .month-actions .btn {
    width: 100%;
  }
  .range-controls {
    flex-direction: column;
    align-items: stretch;
  }
  .range-pickers {
    flex-direction: column;
    align-items: stretch;
  }
  .range-arrow {
    display: none;
  }
  .range-right-actions {
    flex-direction: column;
    align-items: stretch;
  }
  .range-right-actions .btn {
    width: 100%;
  }
  .preset-chips {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
  }
  .search-box {
    max-width: none;
    width: 100%;
  }
  .metric-divider {
    display: none;
  }
  .month-metrics {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 14px;
    padding: 14px;
  }
  .metric-block {
    align-items: flex-start;
  }
}
</style>
