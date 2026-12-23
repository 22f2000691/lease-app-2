<template>
  <Modal
    :is-open="isOpen"
    :title="property ? property.name : 'Property Tenants'"
    :subtitle="property ? property.address : ''"
    max-width="960px"
    @close="emit('close')"
  >
    <div v-if="property" class="ptm-content">
      <!-- Loading State -->
      <div v-if="loading" class="ptm-loading">
        Loading tenants and rent summary for {{ property.name }}...
      </div>

      <template v-else>
        <!-- Property Summary KPI Strip -->
        <div class="ptm-summary-grid">
          <div class="ptm-stat-card">
            <span class="ptm-stat-label">Occupancy</span>
            <strong class="ptm-stat-value">
              {{ occupiedCount }}<span class="ptm-stat-denom"> / {{ totalUnits }} Units</span>
            </strong>
            <small class="ptm-stat-sub">
              {{ occupancyPercent }}% occupied · {{ vacantCount }} vacant
            </small>
          </div>

          <div class="ptm-stat-card">
            <span class="ptm-stat-label">Leases Breakdown</span>
            <strong class="ptm-stat-value text-emerald">{{ activeCount }} Active</strong>
            <small class="ptm-stat-sub">
              <span class="text-amber">{{ renewalDueCount }} renewal due</span>
              <span v-if="expiredCount > 0"> · <span class="text-rose">{{ expiredCount }} expired</span></span>
            </small>
          </div>

          <div class="ptm-stat-card">
            <span class="ptm-stat-label">Monthly Rent Potential</span>
            <strong class="ptm-stat-value text-primary">{{ formatMoney(expectedMonthlyRent) }}</strong>
            <small class="ptm-stat-sub">
              Active & renewal-due tenants
            </small>
          </div>

          <div class="ptm-stat-card">
            <span class="ptm-stat-label">This Month ({{ currentMonthLabel }})</span>
            <strong class="ptm-stat-value text-emerald">{{ formatMoney(monthCollected) }}</strong>
            <small class="ptm-stat-sub">
              <template v-if="monthTotalInvoiced > 0">
                of {{ formatMoney(monthTotalInvoiced) }} invoiced
                <span v-if="monthPending > 0" class="text-amber">({{ formatMoney(monthPending) }} due)</span>
              </template>
              <template v-else>No invoices generated yet</template>
            </small>
          </div>
        </div>

        <!-- Occupancy Progress Bar -->
        <div v-if="totalUnits > 0" class="ptm-occ-bar-wrap">
          <div class="ptm-occ-track">
            <div class="ptm-occ-fill" :style="{ width: `${Math.min(occupancyPercent, 100)}%` }"></div>
          </div>
        </div>

        <!-- Search & Status Filter -->
        <div class="ptm-toolbar">
          <div class="ptm-search-box">
            <Search :size="15" class="ptm-search-icon" />
            <input
              v-model="searchQuery"
              type="text"
              class="ptm-search-input"
              placeholder="Search tenant name, shop unit, phone..."
            />
          </div>

          <div class="ptm-filter-pills">
            <button
              v-for="tab in statusTabs"
              :key="tab.value"
              type="button"
              class="ptm-pill"
              :class="{ active: statusFilter === tab.value }"
              @click="statusFilter = tab.value"
            >
              {{ tab.label }} ({{ tab.count }})
            </button>
          </div>
        </div>

        <!-- Desktop Tenants Table -->
        <div class="table-container desktop-table ptm-table-wrap">
          <table class="modern-table">
            <thead>
              <tr>
                <th>Tenant</th>
                <th>Shop / Unit</th>
                <th>Lease Period</th>
                <th>Current Rent</th>
                <th>Status</th>
                <th>{{ currentMonthLabel }} Rent</th>
                <th style="text-align: right;">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="l in filteredLeases" :key="l.id">
                <td>
                  <div class="tenant-cell">
                    <strong>{{ l.tenant_name }}</strong>
                    <a v-if="l.tenant_mobile" :href="'tel:' + l.tenant_mobile" class="tenant-link">
                      {{ l.tenant_mobile }}
                    </a>
                    <span v-if="l.tenant_email" class="sub-text">{{ l.tenant_email }}</span>
                  </div>
                </td>
                <td>
                  <span class="shop-badge">{{ l.shop_name }}</span>
                </td>
                <td>
                  <div class="date-cell">
                    <span>{{ formatDate(l.start_date) }}</span>
                    <span class="sub-text">to {{ formatDate(l.end_date) }}</span>
                  </div>
                </td>
                <td>
                  <strong>{{ formatMoney(l.current_rent) }}</strong>
                  <div class="sub-text">{{ formatIncrement(l) }}</div>
                </td>
                <td>
                  <span class="badge" :class="getLeaseBadge(l.status)">{{ l.status }}</span>
                  <div v-if="l.status === 'Renewal Due'" class="days-hint">
                    {{ l.days_remaining }} days left
                  </div>
                </td>
                <td>
                  <span
                    v-if="rentByLeaseId.get(l.id)"
                    class="badge"
                    :class="getRentBadge(rentByLeaseId.get(l.id)!.status)"
                  >
                    {{ rentByLeaseId.get(l.id)!.status }}
                  </span>
                  <span v-else class="sub-text">Not invoiced</span>
                </td>
                <td style="text-align: right;">
                  <button class="btn btn-sm btn-light" @click="editLease(l)">
                    <Edit3 :size="13" />
                    <span>Edit</span>
                  </button>
                </td>
              </tr>
              <tr v-if="filteredLeases.length === 0">
                <td colspan="7" class="empty-state">
                  <template v-if="propertyLeases.length === 0">
                    No tenants registered under {{ property.name }} yet.
                  </template>
                  <template v-else>
                    No tenants match your search or status filter.
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Mobile Tenant Cards -->
        <div class="mobile-card-list">
          <div v-for="l in filteredLeases" :key="l.id" class="ptm-mobile-card">
            <div class="ptm-mc-top">
              <div>
                <strong>{{ l.tenant_name }}</strong>
                <div class="sub-text">{{ l.shop_name }}</div>
              </div>
              <span class="badge" :class="getLeaseBadge(l.status)">{{ l.status }}</span>
            </div>

            <div class="ptm-mc-grid">
              <div class="ptm-mc-row">
                <span class="ptm-mc-label">Current Rent</span>
                <strong>{{ formatMoney(l.current_rent) }}</strong>
              </div>
              <div class="ptm-mc-row">
                <span class="ptm-mc-label">Escalation</span>
                <span>{{ formatIncrement(l) }}</span>
              </div>
              <div class="ptm-mc-row">
                <span class="ptm-mc-label">Term</span>
                <span>{{ formatDate(l.start_date) }} → {{ formatDate(l.end_date) }}</span>
              </div>
              <div class="ptm-mc-row">
                <span class="ptm-mc-label">{{ currentMonthLabel }}</span>
                <span
                  v-if="rentByLeaseId.get(l.id)"
                  class="badge"
                  :class="getRentBadge(rentByLeaseId.get(l.id)!.status)"
                >
                  {{ rentByLeaseId.get(l.id)!.status }}
                </span>
                <span v-else class="sub-text">Not invoiced</span>
              </div>
              <div v-if="l.tenant_mobile" class="ptm-mc-row">
                <span class="ptm-mc-label">Phone</span>
                <a :href="'tel:' + l.tenant_mobile" class="tenant-link">{{ l.tenant_mobile }}</a>
              </div>
            </div>

            <div class="ptm-mc-actions">
              <a v-if="l.tenant_mobile" :href="'tel:' + l.tenant_mobile" class="btn btn-sm btn-light ptm-mc-btn">
                <Phone :size="13" />
                <span>Call</span>
              </a>
              <button class="btn btn-sm btn-outline-primary ptm-mc-btn" @click="editLease(l)">
                <Edit3 :size="13" />
                <span>Edit Lease</span>
              </button>
            </div>
          </div>

          <div v-if="filteredLeases.length === 0" class="empty-state">
            <template v-if="propertyLeases.length === 0">
              No tenants registered under {{ property.name }} yet.
            </template>
            <template v-else>
              No tenants match your search or status filter.
            </template>
          </div>
        </div>
      </template>
    </div>

    <template #footer>
      <button type="button" class="btn btn-light" @click="emit('close')">
        Close
      </button>
      <button
        v-if="property"
        type="button"
        class="btn btn-primary"
        @click="addTenantHere"
      >
        <Plus :size="15" />
        <span>Add Tenant to Property</span>
      </button>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { Property, Lease, RentRecord } from '../types';
import { ApiClient } from '../api/client';
import { useLeaseStore } from '../stores/leaseStore';
import Modal from './Modal.vue';
import { formatMoney, formatDate, formatMonthLabel, getCurrentMonthISO } from '../utils/formatters';
import { Search, Edit3, Phone, Plus } from 'lucide-vue-next';

const props = defineProps<{
  isOpen: boolean;
  property: Property | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const store = useLeaseStore();
const loading = ref(false);
const allLeases = ref<Lease[]>([]);
const monthRents = ref<RentRecord[]>([]);
const searchQuery = ref('');
const statusFilter = ref<'all' | 'Active' | 'Renewal Due' | 'Expired'>('all');

const currentMonth = getCurrentMonthISO();
const currentMonthLabel = formatMonthLabel(currentMonth);

async function fetchData() {
  loading.value = true;
  try {
    const [leasesRes, rentsRes] = await Promise.all([
      ApiClient.getLeases(),
      ApiClient.getRents(currentMonth)
    ]);
    allLeases.value = leasesRes;
    monthRents.value = rentsRes;
  } catch {
    allLeases.value = store.leases;
    monthRents.value = store.rents;
  } finally {
    loading.value = false;
  }
}

watch(
  () => [props.isOpen, props.property?.id],
  ([open]) => {
    if (open && props.property) {
      searchQuery.value = '';
      statusFilter.value = 'all';
      fetchData();
    }
  }
);

const propertyLeases = computed(() => {
  if (!props.property) return [];
  return allLeases.value.filter(l => l.property_id === props.property!.id);
});

const activeCount = computed(() =>
  propertyLeases.value.filter(l => l.status === 'Active').length
);
const renewalDueCount = computed(() =>
  propertyLeases.value.filter(l => l.status === 'Renewal Due').length
);
const expiredCount = computed(() =>
  propertyLeases.value.filter(l => l.status === 'Expired').length
);
const occupiedCount = computed(() => activeCount.value + renewalDueCount.value);

const totalUnits = computed(() => Number(props.property?.total_units || 0));
const vacantCount = computed(() => Math.max(0, totalUnits.value - occupiedCount.value));
const occupancyPercent = computed(() => {
  if (totalUnits.value <= 0) return occupiedCount.value > 0 ? 100 : 0;
  return Math.round((occupiedCount.value / totalUnits.value) * 100);
});

const expectedMonthlyRent = computed(() =>
  propertyLeases.value
    .filter(l => l.status !== 'Expired')
    .reduce((sum, l) => sum + Number(l.current_rent || 0), 0)
);

const rentByLeaseId = computed(() => {
  const map = new Map<string, RentRecord>();
  for (const r of monthRents.value) {
    map.set(r.lease_id, r);
  }
  return map;
});

const propertyRents = computed(() => {
  const leaseIds = new Set(propertyLeases.value.map(l => l.id));
  return monthRents.value.filter(r => leaseIds.has(r.lease_id));
});

const monthTotalInvoiced = computed(() =>
  propertyRents.value.reduce((s, r) => s + Number(r.amount || 0), 0)
);
const monthCollected = computed(() =>
  propertyRents.value
    .filter(r => r.status === 'Paid')
    .reduce((s, r) => s + Number(r.amount || 0), 0)
);
const monthPending = computed(() =>
  Math.max(0, Math.round((monthTotalInvoiced.value - monthCollected.value) * 100) / 100)
);

const statusTabs = computed(() => [
  { label: 'All', value: 'all' as const, count: propertyLeases.value.length },
  { label: 'Active', value: 'Active' as const, count: activeCount.value },
  { label: 'Renewal Due', value: 'Renewal Due' as const, count: renewalDueCount.value },
  { label: 'Expired', value: 'Expired' as const, count: expiredCount.value }
]);

const filteredLeases = computed(() => {
  let list = propertyLeases.value;
  if (statusFilter.value !== 'all') {
    list = list.filter(l => l.status === statusFilter.value);
  }
  const q = searchQuery.value.trim().toLowerCase();
  if (q) {
    list = list.filter(l =>
      l.tenant_name.toLowerCase().includes(q) ||
      l.shop_name.toLowerCase().includes(q) ||
      (l.tenant_mobile && l.tenant_mobile.includes(q)) ||
      (l.tenant_email && l.tenant_email.toLowerCase().includes(q))
    );
  }
  return list;
});

function formatIncrement(lease: Lease): string {
  if (lease.annual_increment_type === 'fixed' || (!lease.annual_increment_percent && lease.annual_increment_amount)) {
    return `+${formatMoney(lease.annual_increment_amount)} / yr`;
  }
  return `+${lease.annual_increment_percent || 0}% / yr`;
}

function getLeaseBadge(status?: string) {
  if (status === 'Renewal Due') return 'badge-renewal';
  if (status === 'Expired') return 'badge-expired';
  return 'badge-active';
}

function getRentBadge(status: string) {
  if (status === 'Paid') return 'badge-paid';
  if (status === 'Overdue') return 'badge-overdue';
  return 'badge-pending';
}

function editLease(lease: Lease) {
  emit('close');
  store.openEditLease(lease);
}

function addTenantHere() {
  if (!props.property) return;
  const pid = props.property.id;
  emit('close');
  store.openAddLease(pid);
}
</script>

<style scoped>
.ptm-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ptm-loading {
  text-align: center;
  padding: 36px 16px;
  color: var(--text-muted);
  font-size: 13.5px;
}

.ptm-summary-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.ptm-stat-card {
  background: #f8fafc;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ptm-stat-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.ptm-stat-value {
  font-size: 16px;
  font-weight: 800;
  color: var(--text-main);
}

.ptm-stat-denom {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
}

.ptm-stat-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

.text-primary { color: var(--primary); }
.text-emerald { color: var(--emerald-text); }
.text-amber { color: var(--amber-text); }
.text-rose { color: var(--rose-text); }

.ptm-occ-bar-wrap {
  margin-top: -4px;
}

.ptm-occ-track {
  height: 7px;
  width: 100%;
  background: #e2e8f0;
  border-radius: var(--radius-full);
  overflow: hidden;
}

.ptm-occ-fill {
  height: 100%;
  background: linear-gradient(90deg, #2563eb, #10b981);
  border-radius: var(--radius-full);
  transition: width 0.3s ease;
}

.ptm-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.ptm-search-box {
  position: relative;
  flex: 1;
  min-width: 200px;
  max-width: 300px;
}

.ptm-search-icon {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}

.ptm-search-input {
  width: 100%;
  padding: 7px 12px 7px 34px;
  border: 1.5px solid var(--border-light);
  border-radius: var(--radius-md);
  font-family: var(--font-sans);
  font-size: 13px;
  outline: none;
}
.ptm-search-input:focus {
  border-color: var(--primary);
}

.ptm-filter-pills {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.ptm-pill {
  padding: 6px 11px;
  border: 1px solid var(--border-light);
  background: #ffffff;
  color: var(--text-muted);
  border-radius: var(--radius-full);
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all var(--transition-fast);
}
.ptm-pill.active {
  background: var(--primary);
  color: #ffffff;
  border-color: var(--primary);
}

.ptm-table-wrap {
  border: 1px solid var(--border-light);
}

.tenant-cell,
.date-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tenant-link {
  font-size: 12px;
  color: var(--primary);
  text-decoration: none;
  font-weight: 600;
}
.tenant-link:hover {
  text-decoration: underline;
}

.sub-text {
  font-size: 11.5px;
  color: var(--text-muted);
}

.shop-badge {
  display: inline-flex;
  padding: 3px 9px;
  background: #eff6ff;
  color: var(--primary);
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 700;
}

.days-hint {
  font-size: 11px;
  color: var(--amber-text);
  font-weight: 700;
  margin-top: 3px;
}

.empty-state {
  text-align: center;
  padding: 32px 16px;
  color: var(--text-muted);
  font-size: 13.5px;
}

/* Mobile cards */
.ptm-mobile-card {
  background: #f8fafc;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ptm-mc-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.ptm-mc-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
}

.ptm-mc-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.ptm-mc-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--text-muted);
}

.ptm-mc-actions {
  display: flex;
  gap: 8px;
}

.ptm-mc-btn {
  flex: 1;
}

@media (max-width: 820px) {
  .ptm-summary-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 640px) {
  .ptm-search-box {
    max-width: none;
    width: 100%;
  }
}
</style>
