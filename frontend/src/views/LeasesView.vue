<template>
  <div class="leases-view animate-fade-in">
    <div class="card-glass leases-card">
      <div class="card-toolbar">
        <div>
          <h2>Tenant & Lease Register</h2>
          <p>Complete record of active tenant contracts, compounded escalation, and agreement documents</p>
        </div>
        <button class="btn btn-primary" @click="store.openAddLease()">
          <Plus :size="16" />
          <span>Add Tenant Lease</span>
        </button>
      </div>

      <!-- Filters & Search Toolbar -->
      <div class="filter-bar">
        <div class="search-box">
          <Search :size="16" class="search-icon" />
          <input
            v-model="store.leaseSearch"
            type="text"
            class="search-input"
            placeholder="Search tenant name, shop unit, phone..."
            @input="handleSearch"
          />
        </div>

        <div class="filter-controls">
          <select
            v-model="store.leaseStatusFilter"
            class="filter-select"
            @change="handleSearch"
          >
            <option value="">All Statuses</option>
            <option value="Active">Active Only</option>
            <option value="Renewal Due">Renewal Due (Next 90 Days)</option>
            <option value="Expired">Expired</option>
          </select>
        </div>
      </div>

      <!-- Desktop Data Table -->
      <div class="table-container desktop-table">
        <table class="modern-table">
          <thead>
            <tr>
              <th>Tenant Name</th>
              <th>Property & Unit</th>
              <th>Lease Period</th>
              <th>Current Rent</th>
              <th>Annual Escalation</th>
              <th>Status</th>
              <th>Agreement Doc</th>
              <th style="text-align: right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in store.leases" :key="l.id">
              <td>
                <div class="tenant-cell">
                  <strong>{{ l.tenant_name }}</strong>
                  <a v-if="l.tenant_mobile" :href="'tel:' + l.tenant_mobile" class="tenant-phone">
                    <Phone :size="12" />
                    <span>{{ l.tenant_mobile }}</span>
                  </a>
                  <span class="tenant-addr">{{ l.tenant_address }}</span>
                </div>
              </td>
              <td>
                <strong>{{ l.property?.name || 'Property' }}</strong>
                <span class="shop-badge">{{ l.shop_name }}</span>
              </td>
              <td>
                <div class="date-period">
                  <span>{{ formatDate(l.start_date) }}</span>
                  <span class="date-arrow">→</span>
                  <span>{{ formatDate(l.end_date) }}</span>
                </div>
              </td>
              <td>
                <strong class="rent-amount">{{ formatMoney(l.current_rent) }}</strong>
                <small class="base-amount">Base: {{ formatMoney(l.base_rent_amount) }}</small>
              </td>
              <td>
                <span class="increment-pill">{{ formatIncrement(l) }}</span>
              </td>
              <td>
                <span class="badge" :class="getBadgeClass(l.status)">
                  {{ l.status }}
                </span>
                <div v-if="l.status === 'Renewal Due'" class="days-hint">
                  {{ l.days_remaining }} days left
                </div>
              </td>
              <td>
                <button
                  v-if="getLeaseDocs(l).length > 0"
                  class="btn btn-sm btn-light doc-btn"
                  @click="openDocsModal(l)"
                >
                  <FileText :size="13" />
                  <span class="doc-text">
                    {{ getLeaseDocs(l).length === 1 ? getLeaseDocs(l)[0].fileName : `${getLeaseDocs(l).length} / 6 Docs` }}
                  </span>
                </button>
                <span v-else class="text-muted">-</span>
              </td>
              <td style="text-align: right;">
                <div class="table-actions">
                  <button class="btn btn-sm btn-light" @click="store.openEditLease(l)">
                    <Edit3 :size="14" />
                    <span>Edit</span>
                  </button>
                  <button class="btn btn-sm btn-danger" @click="store.removeLease(l.id)">
                    <Trash2 :size="14" />
                    <span>Delete</span>
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="store.leases.length === 0">
              <td colspan="8" class="empty-state">
                No leases matching your search query or status filter.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Mobile Touch-friendly Card List -->
      <div class="mobile-card-list">
        <div v-for="l in store.leases" :key="l.id" class="mobile-lease-card card-glass">
          <div class="mlc-header">
            <div>
              <strong class="mlc-tenant-name">{{ l.tenant_name }}</strong>
              <div class="mlc-prop-tag">{{ l.property?.name || 'Property' }} • {{ l.shop_name }}</div>
            </div>
            <div class="mlc-status">
              <span class="badge" :class="getBadgeClass(l.status)">{{ l.status }}</span>
              <div v-if="l.status === 'Renewal Due'" class="days-hint">{{ l.days_remaining }}d left</div>
            </div>
          </div>

          <div class="mlc-body">
            <div class="mlc-stat-row">
              <div class="mlc-stat-col">
                <span class="mlc-label">Current Rent</span>
                <strong class="mlc-rent">{{ formatMoney(l.current_rent) }}</strong>
                <small class="base-amount">Base: {{ formatMoney(l.base_rent_amount) }}</small>
              </div>
              <div class="mlc-stat-col mlc-align-right">
                <span class="mlc-label">Escalation</span>
                <span class="increment-pill">{{ formatIncrement(l) }}</span>
              </div>
            </div>

            <div class="mlc-info-row">
              <span class="mlc-label">Lease Term:</span>
              <span class="mlc-term">{{ formatDate(l.start_date) }} → {{ formatDate(l.end_date) }}</span>
            </div>

            <div v-if="l.tenant_mobile" class="mlc-info-row">
              <span class="mlc-label">Phone:</span>
              <a :href="'tel:' + l.tenant_mobile" class="tenant-phone">
                <Phone :size="13" />
                <span>{{ l.tenant_mobile }}</span>
              </a>
            </div>

            <div v-if="getLeaseDocs(l).length > 0" class="mlc-info-row">
              <span class="mlc-label">Documents:</span>
              <button class="btn btn-sm btn-light doc-btn" @click="openDocsModal(l)">
                <FileText :size="13" />
                <span class="doc-text">
                  {{ getLeaseDocs(l).length === 1 ? getLeaseDocs(l)[0].fileName : `${getLeaseDocs(l).length} / 6 Docs` }}
                </span>
              </button>
            </div>
          </div>

          <div class="mlc-actions">
            <button class="btn btn-sm btn-light mlc-btn" @click="store.openEditLease(l)">
              <Edit3 :size="14" />
              <span>Edit</span>
            </button>
            <button class="btn btn-sm btn-danger mlc-btn" @click="store.removeLease(l.id)">
              <Trash2 :size="14" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        <div v-if="store.leases.length === 0" class="empty-state">
          No leases matching your search query or status filter.
        </div>
      </div>
    </div>

    <!-- Multi-Document Quick Viewer Modal -->
    <Modal
      :is-open="!!viewingDocsLease"
      :title="viewingDocsLease ? `${viewingDocsLease.tenant_name} — Documents` : 'Documents'"
      :subtitle="viewingDocsLease ? `${viewingDocsLease.property?.name || ''} • ${viewingDocsLease.shop_name}` : ''"
      max-width="560px"
      @close="viewingDocsLease = null"
    >
      <div v-if="viewingDocsLease" class="quick-docs-list">
        <div v-for="doc in getLeaseDocs(viewingDocsLease)" :key="doc.slot + doc.key" class="quick-doc-item">
          <div class="qd-info">
            <span class="qd-label">{{ doc.label }}</span>
            <strong class="qd-name">{{ doc.fileName }}</strong>
            <small v-if="doc.size" class="qd-size">{{ formatBytes(doc.size) }}</small>
          </div>
          <button class="btn btn-sm btn-outline-primary" @click="viewSingleDoc(doc)">
            <ExternalLink :size="13" />
            <span>Open</span>
          </button>
        </div>
      </div>
      <template #footer>
        <button class="btn btn-light" @click="viewingDocsLease = null">Close</button>
        <button
          v-if="viewingDocsLease"
          class="btn btn-primary"
          @click="editFromDocsModal"
        >
          Manage / Upload Docs
        </button>
      </template>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useLeaseStore } from '../stores/leaseStore';
import { ApiClient } from '../api/client';
import { Lease, LeaseDocument } from '../types';
import { formatMoney, formatDate } from '../utils/formatters';
import { formatBytes } from '../utils/imageCompress';
import Modal from '../components/Modal.vue';
import {
  Plus,
  Search,
  Phone,
  FileText,
  Edit3,
  Trash2,
  ExternalLink
} from 'lucide-vue-next';

const store = useLeaseStore();
const viewingDocsLease = ref<Lease | null>(null);

onMounted(async () => {
  await store.loadProperties();
  await store.loadLeases();
});

function handleSearch() {
  store.loadLeases();
}

function getBadgeClass(status?: string) {
  if (status === 'Active') return 'badge-active';
  if (status === 'Renewal Due') return 'badge-renewal';
  return 'badge-expired';
}

function formatIncrement(lease: any): string {
  if (lease.annual_increment_type === 'fixed' || (!lease.annual_increment_percent && lease.annual_increment_amount)) {
    return `+${formatMoney(lease.annual_increment_amount)} / yr`;
  }
  return `+${lease.annual_increment_percent || 0}% / yr`;
}

function getLeaseDocs(lease: Lease): LeaseDocument[] {
  if (Array.isArray(lease.documents) && lease.documents.length > 0) {
    return lease.documents;
  }
  if (lease.document_name && lease.document_url) {
    return [{
      slot: 'agreement',
      label: 'Agreement PDF',
      fileName: lease.document_name,
      key: lease.document_url,
      url: lease.document_url
    }];
  }
  return [];
}

function openDocsModal(lease: Lease) {
  const docs = getLeaseDocs(lease);
  if (docs.length === 1) {
    viewSingleDoc(docs[0]);
  } else {
    viewingDocsLease.value = lease;
  }
}

async function viewSingleDoc(doc: LeaseDocument) {
  try {
    const viewUrl = await ApiClient.getDocumentViewUrl(doc);
    if (viewUrl.startsWith('data:')) {
      const win = window.open();
      if (win) {
        win.document.write(`<iframe src="${viewUrl}" frameborder="0" style="border:0;width:100%;height:100%;" allowfullscreen></iframe>`);
      } else {
        const a = document.createElement('a');
        a.href = viewUrl;
        a.download = doc.fileName || 'lease-document';
        a.click();
      }
    } else {
      window.open(viewUrl, '_blank', 'noopener,noreferrer');
    }
  } catch (err: any) {
    alert(err.message || 'Could not open document');
  }
}

function editFromDocsModal() {
  if (!viewingDocsLease.value) return;
  const target = viewingDocsLease.value;
  viewingDocsLease.value = null;
  store.openEditLease(target);
}
</script>

<style scoped>
.leases-card {
  padding: 24px;
}

.card-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 20px;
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

.filter-bar {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}

.search-box {
  position: relative;
  flex: 1;
  min-width: 240px;
}

.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
}

.search-input {
  width: 100%;
  padding: 9px 12px 9px 36px;
  border: 1.5px solid var(--border-light);
  border-radius: var(--radius-md);
  font-family: var(--font-sans);
  font-size: 13.5px;
  outline: none;
  background: #ffffff;
  transition: all var(--transition-fast);
}
.search-input:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
}

.filter-select {
  padding: 9px 14px;
  border: 1.5px solid var(--border-light);
  border-radius: var(--radius-md);
  font-family: var(--font-sans);
  font-size: 13.5px;
  outline: none;
  background: #ffffff;
  color: var(--text-main);
}
.filter-select:focus {
  border-color: var(--primary);
}

.tenant-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tenant-phone {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--primary);
  text-decoration: none;
  font-weight: 600;
}
.tenant-phone:hover {
  text-decoration: underline;
}

.tenant-addr {
  font-size: 11.5px;
  color: var(--text-muted);
  max-width: 220px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shop-badge {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.date-period {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #334155;
}

.date-arrow {
  color: var(--text-muted);
}

.rent-amount {
  display: block;
  font-size: 14.5px;
  color: var(--text-main);
}

.base-amount {
  font-size: 11.5px;
  color: var(--text-muted);
}

.increment-pill {
  display: inline-flex;
  padding: 3px 8px;
  background: #eff6ff;
  color: #1e40af;
  border-radius: var(--radius-full);
  font-size: 11.5px;
  font-weight: 700;
}

.days-hint {
  font-size: 11px;
  color: var(--amber-text);
  font-weight: 600;
  margin-top: 2px;
}

.doc-btn {
  max-width: 160px;
}

.doc-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.table-actions {
  display: inline-flex;
  gap: 6px;
}

.empty-state {
  text-align: center;
  padding: 40px 16px;
  color: var(--text-muted);
}

.quick-docs-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.quick-doc-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  background: #f8fafc;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
}

.qd-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.qd-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--primary);
}

.qd-name {
  font-size: 13px;
  color: var(--text-main);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qd-size {
  font-size: 11px;
  color: var(--text-muted);
}

/* Mobile Lease Cards */
.mobile-lease-card {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-light);
}

.mlc-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.mlc-tenant-name {
  font-size: 15px;
  color: var(--text-main);
  display: block;
}

.mlc-prop-tag {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.mlc-status {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.mlc-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: #f8fafc;
  padding: 12px;
  border-radius: var(--radius-sm);
  font-size: 13px;
}

.mlc-stat-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border-light);
}

.mlc-stat-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mlc-align-right {
  align-items: flex-end;
}

.mlc-label {
  font-size: 11px;
  color: var(--text-muted);
  text-transform: uppercase;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.mlc-rent {
  font-size: 16px;
  color: var(--text-main);
  font-weight: 800;
}

.mlc-info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
}

.mlc-term {
  font-weight: 600;
  color: #334155;
}

.mlc-actions {
  display: flex;
  gap: 8px;
}

.mlc-btn {
  flex: 1;
  min-height: 40px;
}

@media (max-width: 640px) {
  .leases-card {
    padding: 16px;
  }
  .card-toolbar {
    flex-direction: column;
    align-items: stretch;
  }
  .card-toolbar button {
    width: 100%;
  }
  .filter-bar {
    flex-direction: column;
  }
  .search-box {
    width: 100%;
    min-width: 0;
  }
  .filter-controls, .filter-select {
    width: 100%;
  }
}
</style>
