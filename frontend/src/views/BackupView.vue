<template>
  <div class="backup-view animate-fade-in">
    <!-- Cloudflare R2 Storage Usage Card -->
    <div class="card-glass section-card">
      <div class="card-header-row">
        <div>
          <h2>Cloudflare R2 Document Storage</h2>
          <p>Private object storage locked behind authenticated signed links</p>
        </div>
        <button class="btn btn-sm btn-light" :disabled="loadingUsage" @click="loadUsage">
          <RefreshCw :size="14" :class="{ spin: loadingUsage }" />
          <span>Refresh</span>
        </button>
      </div>

      <div class="storage-stats-grid">
        <div class="s-stat">
          <span class="s-label">Storage Used</span>
          <strong class="s-val text-primary">{{ formatBytes(usage.usedBytes) }}</strong>
          <small class="s-sub">{{ usage.fileCount }} stored document{{ usage.fileCount === 1 ? '' : 's' }}</small>
        </div>

        <div class="s-stat">
          <span class="s-label">Worker Safety Cap</span>
          <strong class="s-val">{{ formatBytes(usage.softCapBytes) }}</strong>
          <small class="s-sub">Blocks uploads above cap</small>
        </div>

        <div class="s-stat">
          <span class="s-label">Cloudflare Free Tier</span>
          <strong class="s-val text-emerald">{{ formatBytes(usage.freeTierBytes) }}</strong>
          <small class="s-sub">$0 egress • 1M writes / 10M reads</small>
        </div>
      </div>

      <div class="usage-bar-wrap">
        <div class="usage-bar-header">
          <span>Usage vs Free Tier ({{ freeTierPercent.toFixed(2) }}%)</span>
          <span class="security-chip">🔒 Private Bucket</span>
        </div>
        <div class="usage-track">
          <div class="usage-fill" :style="{ width: `${Math.max(freeTierPercent > 0 ? 1 : 0, Math.min(freeTierPercent, 100))}%` }"></div>
        </div>
      </div>
    </div>

    <!-- Backup Export Card -->
    <div class="card-glass section-card">
      <div class="card-header-row">
        <div>
          <h2>Export & Backup Your Data</h2>
          <p>Download a complete snapshot to keep safely on your computer or upload to Google Drive</p>
        </div>
      </div>

      <div class="backup-actions-grid">
        <div class="action-tile">
          <div class="tile-icon tile-blue">
            <Download :size="20" />
          </div>
          <div class="tile-body">
            <strong>Full Backup (JSON)</strong>
            <p>All properties, leases, rent records, and document references. Use this file with Restore below.</p>
          </div>
          <button class="btn btn-primary" :disabled="exporting" @click="handleExportJson">
            <Download :size="15" />
            <span>{{ exporting ? 'Preparing...' : 'Download JSON Backup' }}</span>
          </button>
        </div>

        <div class="action-tile">
          <div class="tile-icon tile-emerald">
            <FileSpreadsheet :size="20" />
          </div>
          <div class="tile-body">
            <strong>Spreadsheet Exports (CSV)</strong>
            <p>Open directly in Excel or Google Sheets for accounting and offline records.</p>
          </div>
          <div class="csv-btn-row">
            <button class="btn btn-sm btn-outline-primary" :disabled="exporting" @click="handleExportLeasesCsv">
              Leases CSV
            </button>
            <button class="btn btn-sm btn-outline-primary" :disabled="exporting" @click="handleExportRentsCsv">
              Rent Records CSV
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Restore From Backup Card -->
    <div class="card-glass section-card">
      <div class="card-header-row">
        <div>
          <h2>Restore from Backup (JSON)</h2>
          <p>Safely merge a previously downloaded LeaseTracker JSON backup back into your account</p>
        </div>
      </div>

      <div class="restore-dropzone">
        <label class="restore-pick-btn btn btn-light">
          <Upload :size="15" />
          <span>Choose Backup (.json) File</span>
          <input
            type="file"
            accept=".json,application/json"
            class="hidden-input"
            @change="handleBackupFileSelect"
          />
        </label>
        <small class="restore-hint">
          Safe merge: existing records owned by your account are updated; records belonging to other accounts are strictly skipped.
        </small>
      </div>

      <div v-if="parseError" class="banner banner-error">
        ⚠️ {{ parseError }}
      </div>

      <div v-if="previewBackup" class="preview-card">
        <div class="preview-top">
          <div>
            <strong>Ready to Restore: {{ previewFileName }}</strong>
            <small class="preview-sub">
              Exported {{ formatExportDate(previewBackup.exportedAt) }}
              <span v-if="previewBackup.landlordEmail"> · from {{ previewBackup.landlordEmail }}</span>
            </small>
          </div>
          <button type="button" class="btn btn-sm btn-light" @click="clearPreview">Cancel</button>
        </div>

        <div class="preview-counts">
          <span class="count-pill">{{ previewBackup.properties.length }} Properties</span>
          <span class="count-pill">{{ previewBackup.leases.length }} Leases</span>
          <span class="count-pill">{{ previewBackup.rent_records.length }} Rent Records</span>
        </div>

        <button
          class="btn btn-primary"
          :disabled="restoring"
          @click="handleRestoreConfirm"
        >
          <RotateCcw :size="15" />
          <span>{{ restoring ? 'Restoring Data...' : 'Confirm & Restore Backup' }}</span>
        </button>
      </div>

      <div v-if="restoreResult" class="banner banner-success">
        ✅ {{ restoreResult }}
      </div>

      <p class="backup-footnote">
        Note: JSON backups store all properties, leases, rent history, and document metadata/keys. Actual PDF and image files remain stored privately in Cloudflare R2.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { ApiClient } from '../api/client';
import { useLeaseStore } from '../stores/leaseStore';
import { useNotificationStore } from '../stores/notificationStore';
import { formatBytes } from '../utils/imageCompress';
import {
  Download,
  Upload,
  RefreshCw,
  FileSpreadsheet,
  RotateCcw
} from 'lucide-vue-next';

const store = useLeaseStore();
const notify = useNotificationStore();

const loadingUsage = ref(false);
const exporting = ref(false);
const restoring = ref(false);

const usage = ref({
  storage: 'r2' as 'r2' | 'supabase' | 'local',
  usedBytes: 0,
  fileCount: 0,
  softCapBytes: 2 * 1024 * 1024 * 1024,
  freeTierBytes: 10 * 1024 * 1024 * 1024
});

const previewBackup = ref<any>(null);
const previewFileName = ref('');
const parseError = ref('');
const restoreResult = ref('');

const freeTierPercent = computed(() => {
  if (!usage.value.freeTierBytes) return 0;
  return (usage.value.usedBytes / usage.value.freeTierBytes) * 100;
});

onMounted(() => {
  loadUsage();
});

async function loadUsage() {
  loadingUsage.value = true;
  try {
    usage.value = await ApiClient.getStorageUsage();
  } catch (err: any) {
    notify.addToast(err.message || 'Could not load storage usage', 'error');
  } finally {
    loadingUsage.value = false;
  }
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function csvCell(val: any): string {
  const str = String(val ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function handleExportJson() {
  exporting.value = true;
  try {
    const backup = await ApiClient.exportBackup();
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      JSON.stringify(backup, null, 2),
      `leasetracker-backup-${dateStamp}.json`,
      'application/json'
    );
    notify.addToast('Full JSON backup downloaded', 'success');
  } catch (err: any) {
    notify.addToast(err.message || 'Backup export failed', 'error');
  } finally {
    exporting.value = false;
  }
}

async function handleExportLeasesCsv() {
  exporting.value = true;
  try {
    const backup = await ApiClient.exportBackup();
    const propMap = new Map<string, string>((backup.properties || []).map((p: any) => [p.id, p.name]));
    const headers = [
      'Property', 'Shop/Unit', 'Tenant Name', 'Mobile', 'Email',
      'Start Date', 'End Date', 'Base Rent', 'Increment Type',
      'Increment %', 'Increment Fixed', 'Due Day', 'Documents Count'
    ];
    const rows = (backup.leases || []).map((l: any) => [
      propMap.get(l.property_id) || '',
      l.shop_name,
      l.tenant_name,
      l.tenant_mobile || '',
      l.tenant_email || '',
      l.start_date,
      l.end_date,
      l.base_rent_amount,
      l.annual_increment_type || 'percent',
      l.annual_increment_percent || 0,
      l.annual_increment_amount || 0,
      l.due_day || 5,
      Array.isArray(l.documents) ? l.documents.length : (l.document_name ? 1 : 0)
    ].map(csvCell).join(','));

    const csv = [headers.join(','), ...rows].join('\n');
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(csv, `leasetracker-leases-${dateStamp}.csv`, 'text/csv;charset=utf-8;');
    notify.addToast('Leases CSV exported', 'success');
  } catch (err: any) {
    notify.addToast(err.message || 'CSV export failed', 'error');
  } finally {
    exporting.value = false;
  }
}

async function handleExportRentsCsv() {
  exporting.value = true;
  try {
    const backup = await ApiClient.exportBackup();
    const leaseMap = new Map<string, any>((backup.leases || []).map((l: any) => [l.id, l]));
    const headers = ['Month', 'Tenant Name', 'Shop/Unit', 'Amount', 'Due Date', 'Status', 'Paid Date', 'Notes'];
    const rows = (backup.rent_records || []).map((r: any) => {
      const l = leaseMap.get(r.lease_id);
      return [
        r.month,
        l?.tenant_name || '',
        l?.shop_name || '',
        r.amount,
        r.due_date,
        r.status,
        r.paid_date || '',
        r.notes || ''
      ].map(csvCell).join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(csv, `leasetracker-rents-${dateStamp}.csv`, 'text/csv;charset=utf-8;');
    notify.addToast('Rent records CSV exported', 'success');
  } catch (err: any) {
    notify.addToast(err.message || 'CSV export failed', 'error');
  } finally {
    exporting.value = false;
  }
}

function handleBackupFileSelect(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  parseError.value = '';
  restoreResult.value = '';
  previewBackup.value = null;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ''));
      if (
        !parsed ||
        parsed.app !== 'LeaseTracker' ||
        !Array.isArray(parsed.properties) ||
        !Array.isArray(parsed.leases) ||
        !Array.isArray(parsed.rent_records)
      ) {
        throw new Error('This does not look like a valid LeaseTracker backup JSON file.');
      }
      previewBackup.value = parsed;
      previewFileName.value = file.name;
    } catch (err: any) {
      parseError.value = err.message || 'Failed to parse JSON file.';
    }
  };
  reader.readAsText(file);
  input.value = '';
}

function clearPreview() {
  previewBackup.value = null;
  previewFileName.value = '';
  parseError.value = '';
}

async function handleRestoreConfirm() {
  if (!previewBackup.value) return;
  restoring.value = true;
  restoreResult.value = '';
  try {
    const res = await ApiClient.restoreBackup(previewBackup.value);
    restoreResult.value = res.message;
    notify.addToast(res.message, 'success');
    previewBackup.value = null;
    previewFileName.value = '';
    await store.refreshAll();
    await loadUsage();
  } catch (err: any) {
    notify.addToast(err.message || 'Restore failed', 'error');
    parseError.value = err.message || 'Restore failed';
  } finally {
    restoring.value = false;
  }
}

function formatExportDate(iso?: string): string {
  if (!iso) return 'unknown date';
  try {
    return new Date(iso).toLocaleString('en-IN');
  } catch {
    return iso;
  }
}
</script>

<style scoped>
.backup-view {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.section-card {
  padding: 24px;
}

.card-header-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.card-header-row h2 {
  font-size: 18px;
  font-weight: 800;
  color: var(--text-main);
}

.card-header-row p {
  font-size: 13px;
  color: var(--text-muted);
  margin-top: 3px;
}

.storage-stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
  margin-bottom: 16px;
}

.s-stat {
  background: #f8fafc;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.s-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--text-muted);
  letter-spacing: 0.04em;
}

.s-val {
  font-size: 19px;
  font-weight: 800;
  color: var(--text-main);
}

.s-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

.text-primary { color: var(--primary); }
.text-emerald { color: var(--emerald-text); }

.usage-bar-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.usage-bar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
}

.security-chip {
  font-size: 11px;
  font-weight: 700;
  color: var(--emerald-text);
  background: var(--emerald-bg);
  border: 1px solid var(--emerald-border);
  padding: 2px 9px;
  border-radius: var(--radius-full);
}

.usage-track {
  height: 10px;
  width: 100%;
  background: #e2e8f0;
  border-radius: var(--radius-full);
  overflow: hidden;
}

.usage-fill {
  height: 100%;
  background: linear-gradient(90deg, #2563eb, #10b981);
  border-radius: var(--radius-full);
  transition: width 0.3s ease;
}

.backup-actions-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}

.action-tile {
  background: #f8fafc;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tile-icon {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
}

.tile-blue {
  background: var(--primary-subtle);
  color: var(--primary);
}

.tile-emerald {
  background: var(--emerald-bg);
  color: var(--emerald-text);
}

.tile-body strong {
  font-size: 14.5px;
  color: var(--text-main);
}

.tile-body p {
  font-size: 12.5px;
  color: var(--text-muted);
  margin-top: 4px;
  line-height: 1.4;
}

.csv-btn-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.restore-dropzone {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.restore-pick-btn {
  cursor: pointer;
}

.hidden-input {
  display: none;
}

.restore-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.preview-card {
  margin-top: 16px;
  background: #f8fafc;
  border: 1px solid var(--primary-border);
  border-radius: var(--radius-md);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.preview-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.preview-sub {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.preview-counts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.count-pill {
  font-size: 12px;
  font-weight: 700;
  background: #ffffff;
  border: 1px solid var(--border-light);
  padding: 4px 10px;
  border-radius: var(--radius-full);
}

.banner {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  font-size: 13px;
  font-weight: 600;
}

.banner-error {
  background: var(--rose-bg);
  border: 1px solid var(--rose-border);
  color: var(--rose-text);
}

.banner-success {
  background: var(--emerald-bg);
  border: 1px solid var(--emerald-border);
  color: #065f46;
}

.backup-footnote {
  margin-top: 14px;
  font-size: 12px;
  color: var(--text-muted);
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@media (max-width: 768px) {
  .section-card {
    padding: 16px;
  }
  .storage-stats-grid,
  .backup-actions-grid {
    grid-template-columns: 1fr;
  }
  .csv-btn-row .btn,
  .action-tile .btn,
  .preview-card .btn {
    width: 100%;
  }
}
</style>
