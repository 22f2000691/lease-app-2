<template>
  <Modal
    :is-open="store.isLeaseModalOpen"
    :title="isEditing ? 'Edit Tenant Lease' : 'Add New Tenant Lease'"
    :subtitle="isEditing ? 'Modify lease dates, rent amount or agreement document' : 'Register a new tenant, shop unit, and rental agreement'"
    max-width="840px"
    @close="store.isLeaseModalOpen = false"
  >
    <form @submit.prevent="handleSubmit" id="leaseForm" class="lease-form-grid">
      <!-- Tenant Info -->
      <div class="form-group">
        <label for="tenantName">Tenant Full Name *</label>
        <input
          id="tenantName"
          v-model="form.tenant_name"
          type="text"
          class="input-control"
          placeholder="Tenant full name"
          required
        />
      </div>

      <div class="form-group">
        <label for="tenantMobile">Mobile Contact Number</label>
        <input
          id="tenantMobile"
          v-model="form.tenant_mobile"
          type="tel"
          class="input-control"
          placeholder="Mobile number"
        />
      </div>

      <div class="form-group">
        <label for="tenantEmail">Tenant Account Email (For Tenant Portal)</label>
        <input
          id="tenantEmail"
          v-model="form.tenant_email"
          type="email"
          class="input-control"
          placeholder="Tenant email address"
        />
      </div>

      <div class="form-group full-width">
        <label for="tenantAddress">Tenant Permanent Address *</label>
        <textarea
          id="tenantAddress"
          v-model="form.tenant_address"
          class="input-control"
          placeholder="Tenant permanent address or registered office"
          rows="2"
          required
        ></textarea>
      </div>

      <!-- Unit Info -->
      <div class="form-group">
        <label for="leaseProperty">Property / Commercial Location *</label>
        <select
          id="leaseProperty"
          v-model="form.property_id"
          class="input-control"
          required
        >
          <option value="" disabled>Select property location</option>
          <option v-for="p in store.properties" :key="p.id" :value="p.id">
            {{ p.name }}
          </option>
        </select>
      </div>

      <div class="form-group">
        <label for="shopName">Shop No. / Unit / Shop Name *</label>
        <input
          id="shopName"
          v-model="form.shop_name"
          type="text"
          class="input-control"
          placeholder="Shop number or unit name"
          required
        />
      </div>

      <!-- Dates -->
      <div class="form-group">
        <label for="startDate">Lease Start Date (dd/mm/yyyy) *</label>
        <DateInputDMY
          id="startDate"
          v-model="form.start_date"
          required
        />
      </div>

      <div class="form-group">
        <label for="endDate">Lease End Date (dd/mm/yyyy) *</label>
        <DateInputDMY
          id="endDate"
          v-model="form.end_date"
          required
        />
      </div>

      <!-- Rent Escrow -->
      <div class="form-group">
        <label for="baseRent">Base Monthly Rent (₹) *</label>
        <input
          id="baseRent"
          v-model.number="form.base_rent_amount"
          type="number"
          step="0.01"
          min="0"
          class="input-control"
          placeholder="Monthly rent amount"
          required
        />
      </div>

      <!-- Increment Type & Amount -->
      <div class="form-group full-width increment-box card-glass">
        <label class="increment-main-label">Annual Increment Escalation</label>
        <div class="increment-type-toggle">
          <button
            type="button"
            class="toggle-btn"
            :class="{ active: form.annual_increment_type === 'percent' }"
            @click="form.annual_increment_type = 'percent'"
          >
            Percentage (%)
          </button>
          <button
            type="button"
            class="toggle-btn"
            :class="{ active: form.annual_increment_type === 'fixed' }"
            @click="form.annual_increment_type = 'fixed'"
          >
            Fixed Amount (₹)
          </button>
        </div>

        <div v-if="form.annual_increment_type === 'percent'" class="increment-input-field">
          <label for="incrementPercent">Annual Increment Rate (%)</label>
          <div class="input-with-affix">
            <input
              id="incrementPercent"
              v-model.number="form.annual_increment_percent"
              type="number"
              step="0.1"
              min="0"
              class="input-control"
              placeholder="e.g. 5"
            />
            <span class="affix suffix">% / yr</span>
          </div>
          <small class="hint-text">Compounding annually on base rent</small>
        </div>

        <div v-else class="increment-input-field">
          <label for="incrementAmount">Annual Increment Fixed Amount (₹)</label>
          <div class="input-with-affix">
            <span class="affix prefix">₹</span>
            <input
              id="incrementAmount"
              v-model.number="form.annual_increment_amount"
              type="number"
              step="100"
              min="0"
              class="input-control with-prefix"
              placeholder="e.g. 1000"
            />
            <span class="affix suffix">/ yr</span>
          </div>
          <small class="hint-text">Flat rupee addition added for each completed year</small>
        </div>
      </div>

      <div class="form-group">
        <label for="dueDay">Monthly Rent Due Day (1-28)</label>
        <input
          id="dueDay"
          v-model.number="form.due_day"
          type="number"
          min="1"
          max="28"
          class="input-control"
          placeholder="Day of month (1–28)"
        />
      </div>

      <div class="form-group">
        <label for="manualStatus">Status Override</label>
        <select id="manualStatus" v-model="form.manual_status" class="input-control">
          <option :value="null">Auto Calculate (Recommended)</option>
          <option value="Active">Active</option>
          <option value="Renewal Due">Renewal Due</option>
          <option value="Expired">Expired</option>
        </select>
      </div>

      <!-- 6-Slot Document Vault (Private Cloudflare R2) -->
      <div class="form-group full-width docs-section">
        <div class="docs-section-header">
          <div>
            <label class="increment-main-label" style="margin-bottom: 2px;">
              Tenant & Lease Documents ({{ uploadedDocsCount }} / 6)
            </label>
            <small class="hint-text">
              Stored privately in Cloudflare R2. Images are auto-compressed; max 5 MB per file.
            </small>
          </div>
          <span class="docs-security-badge">🔒 Private • Signed Links</span>
        </div>

        <div class="docs-grid">
          <div
            v-for="slotDef in DOCUMENT_SLOTS"
            :key="slotDef.key"
            class="doc-slot-card"
            :class="{ 'slot-filled': !!docsBySlot[slotDef.key] }"
          >
            <div class="slot-top">
              <div class="slot-title-wrap">
                <FileText :size="14" class="slot-icon" />
                <strong>{{ slotDef.label }}</strong>
              </div>
              <span v-if="docsBySlot[slotDef.key]" class="slot-status-pill">Uploaded</span>
              <span v-else class="slot-status-empty">Empty</span>
            </div>

            <div v-if="slotUploading[slotDef.key]" class="slot-uploading">
              <Loader2 :size="14" class="spin" />
              <span>Compressing & uploading...</span>
            </div>

            <template v-else-if="docsBySlot[slotDef.key]">
              <div class="slot-file-meta">
                <span class="slot-filename" :title="docsBySlot[slotDef.key]!.fileName">
                  {{ docsBySlot[slotDef.key]!.fileName }}
                </span>
                <small v-if="docsBySlot[slotDef.key]!.size" class="slot-size">
                  {{ formatBytes(docsBySlot[slotDef.key]!.size) }}
                </small>
              </div>
              <small v-if="slotNotes[slotDef.key]" class="slot-note">{{ slotNotes[slotDef.key] }}</small>

              <div class="slot-actions">
                <button
                  type="button"
                  class="slot-btn slot-btn-primary"
                  @click="viewSlotDoc(slotDef.key)"
                >
                  <ExternalLink :size="12" />
                  <span>View</span>
                </button>

                <label class="slot-btn slot-btn-light" title="Replace file">
                  <Upload :size="12" />
                  <span>Replace</span>
                  <input
                    type="file"
                    class="hidden-file-input"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                    @change="(e) => handleSlotFileChange(e, slotDef.key)"
                  />
                </label>

                <button
                  v-if="slotDef.key === 'agreement'"
                  type="button"
                  class="slot-btn slot-btn-light"
                  title="Move current agreement to Previous Agreement slot"
                  @click="archiveToPrevious"
                >
                  <Archive :size="12" />
                  <span>→ Prev</span>
                </button>

                <button
                  type="button"
                  class="slot-btn slot-btn-danger"
                  title="Remove document"
                  @click="removeSlotDoc(slotDef.key)"
                >
                  <Trash2 :size="12" />
                </button>
              </div>
            </template>

            <template v-else>
              <small class="slot-hint">{{ slotDef.hint }}</small>
              <label class="slot-upload-drop">
                <Upload :size="14" />
                <span>Upload file</span>
                <input
                  type="file"
                  class="hidden-file-input"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                  @change="(e) => handleSlotFileChange(e, slotDef.key)"
                />
              </label>
            </template>

            <div v-if="slotErrors[slotDef.key]" class="upload-error-msg">
              ⚠️ {{ slotErrors[slotDef.key] }}
            </div>
          </div>
        </div>
      </div>

      <!-- Live Calculation Banner -->
      <div class="full-width calculation-preview card-glass">
        <div class="calc-header">
          <Info :size="16" />
          <span>
            {{ form.annual_increment_type === 'fixed' ? 'Real-time Fixed Escalation Preview' : 'Real-time Compounding Escalation Preview' }}
          </span>
        </div>
        <div class="calc-body">
          <div class="calc-item">
            <small>Effective Current Monthly Rent:</small>
            <strong>{{ previewCurrentRent }}</strong>
          </div>
          <div class="calc-item">
            <small>Calculated Status:</small>
            <span class="badge" :class="previewBadgeClass">{{ previewStatusText }}</span>
          </div>
        </div>
      </div>
    </form>

    <template #footer>
      <button
        type="button"
        class="btn btn-light"
        @click="store.isLeaseModalOpen = false"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="leaseForm"
        class="btn btn-primary"
        :disabled="store.loading.action"
      >
        {{ store.loading.action ? 'Saving...' : (isEditing ? 'Update Lease' : 'Register Lease') }}
      </button>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useLeaseStore } from '../stores/leaseStore';
import { ApiClient } from '../api/client';
import { DOCUMENT_SLOTS, DocumentSlotKey, LeaseDocument } from '../types';
import { compressImageIfNeeded, formatBytes } from '../utils/imageCompress';
import Modal from './Modal.vue';
import DateInputDMY from './DateInputDMY.vue';
import {
  formatMoney,
  calculateCurrentRent,
  getLeaseStatus,
  getTodayISO
} from '../utils/formatters';
import { Info, Loader2, ExternalLink, FileText, Upload, Trash2, Archive } from 'lucide-vue-next';

const store = useLeaseStore();

const isEditing = computed(() => !!store.editingLease);

function emptySlotRecord<T>(val: T): Record<DocumentSlotKey, T> {
  return {
    agreement: val,
    aadhaar: val,
    pan: val,
    trade_license: val,
    previous_agreement: val,
    misc: val
  };
}

const docsBySlot = ref<Record<DocumentSlotKey, LeaseDocument | null>>(emptySlotRecord(null));
const slotUploading = ref<Record<DocumentSlotKey, boolean>>(emptySlotRecord(false));
const slotErrors = ref<Record<DocumentSlotKey, string>>(emptySlotRecord(''));
const slotNotes = ref<Record<DocumentSlotKey, string>>(emptySlotRecord(''));

const uploadedDocsCount = computed(() =>
  Object.values(docsBySlot.value).filter(Boolean).length
);

const isAnyUploading = computed(() =>
  Object.values(slotUploading.value).some(Boolean)
);

const form = ref({
  property_id: '',
  shop_name: '',
  tenant_name: '',
  tenant_email: '',
  tenant_mobile: '',
  tenant_address: '',
  start_date: getTodayISO(),
  end_date: '',
  base_rent_amount: 0,
  annual_increment_type: 'percent' as 'percent' | 'fixed',
  annual_increment_percent: 0,
  annual_increment_amount: 0,
  due_day: 1,
  manual_status: null as string | null
});

watch(
  () => store.isLeaseModalOpen,
  (open) => {
    slotErrors.value = emptySlotRecord('');
    slotNotes.value = emptySlotRecord('');
    slotUploading.value = emptySlotRecord(false);
    docsBySlot.value = emptySlotRecord(null);
    if (open) {
      if (store.editingLease) {
        const l = store.editingLease;
        form.value = {
          property_id: l.property_id,
          shop_name: l.shop_name,
          tenant_name: l.tenant_name,
          tenant_email: l.tenant_email || '',
          tenant_mobile: l.tenant_mobile || '',
          tenant_address: l.tenant_address,
          start_date: l.start_date,
          end_date: l.end_date,
          base_rent_amount: l.base_rent_amount,
          annual_increment_type: l.annual_increment_type || (l.annual_increment_amount ? 'fixed' : 'percent'),
          annual_increment_percent: l.annual_increment_percent || 0,
          annual_increment_amount: l.annual_increment_amount || 0,
          due_day: l.due_day,
          manual_status: l.manual_status || null
        };
        const loadedDocs = Array.isArray(l.documents) ? l.documents : [];
        if (loadedDocs.length > 0) {
          for (const d of loadedDocs) {
            if (d?.slot && d.slot in docsBySlot.value) {
              docsBySlot.value[d.slot] = { ...d };
            }
          }
        } else if (l.document_name && l.document_url) {
          // Backward compatibility for legacy single-document leases
          docsBySlot.value.agreement = {
            slot: 'agreement',
            label: 'Agreement PDF',
            fileName: l.document_name,
            key: l.document_url,
            url: l.document_url,
            storage: /^https?:\/\//i.test(l.document_url) ? 'supabase' : (l.document_url.startsWith('data:') ? 'local' : 'r2')
          };
        }
      } else {
        // Default 1-year from today
        const start = new Date();
        const end = new Date();
        end.setFullYear(end.getFullYear() + 1);

        form.value = {
          property_id: store.defaultLeasePropertyId || store.properties[0]?.id || '',
          shop_name: '',
          tenant_name: '',
          tenant_email: '',
          tenant_mobile: '',
          tenant_address: '',
          start_date: start.toISOString().slice(0, 10),
          end_date: end.toISOString().slice(0, 10),
          base_rent_amount: 0,
          annual_increment_type: 'percent',
          annual_increment_percent: 0,
          annual_increment_amount: 0,
          due_day: 1,
          manual_status: null
        };
      }
    }
  }
);

// Calculation preview
const previewCurrentRent = computed(() => {
  if (!form.value.start_date || !form.value.base_rent_amount) return '₹0.00';
  const val = calculateCurrentRent({
    start_date: form.value.start_date,
    base_rent_amount: form.value.base_rent_amount,
    annual_increment_type: form.value.annual_increment_type,
    annual_increment_percent: form.value.annual_increment_percent,
    annual_increment_amount: form.value.annual_increment_amount
  });
  return formatMoney(val);
});

const previewStatus = computed(() => {
  if (!form.value.end_date) return { status: 'Active', daysRemaining: 0 };
  return getLeaseStatus({
    manual_status: form.value.manual_status,
    end_date: form.value.end_date
  });
});

const previewStatusText = computed(() => {
  const { status, daysRemaining } = previewStatus.value;
  if (status === 'Renewal Due') return `Renewal Due (${daysRemaining} days left)`;
  if (status === 'Expired') return 'Expired';
  return 'Active';
});

const previewBadgeClass = computed(() => {
  const s = previewStatus.value.status;
  if (s === 'Renewal Due') return 'badge-renewal';
  if (s === 'Expired') return 'badge-expired';
  return 'badge-active';
});

async function handleSlotFileChange(e: Event, slot: DocumentSlotKey) {
  const target = e.target as HTMLInputElement;
  const rawFile = target.files?.[0];
  if (!rawFile) return;

  slotErrors.value[slot] = '';
  slotNotes.value[slot] = '';
  slotUploading.value[slot] = true;

  try {
    const { file, compressed, originalBytes, finalBytes } = await compressImageIfNeeded(rawFile);

    if (file.size > 5 * 1024 * 1024) {
      throw new Error(`File is ${formatBytes(file.size)}. Maximum allowed size is 5 MB.`);
    }

    const existing = docsBySlot.value[slot];
    // Only auto-delete old key on server immediately if replacing a draft upload not yet saved on an existing lease
    const isSavedOnLease = (store.editingLease?.documents || []).some((d) => d.key === existing?.key);
    const replaceKey = existing?.key && !isSavedOnLease ? existing.key : undefined;

    const uploaded = await store.uploadDocument(file, slot, replaceKey);
    docsBySlot.value[slot] = uploaded;
    if (compressed) {
      slotNotes.value[slot] = `Auto-compressed: ${formatBytes(originalBytes)} → ${formatBytes(finalBytes)}`;
    }
  } catch (err: any) {
    slotErrors.value[slot] = err.message || 'Upload failed';
  } finally {
    slotUploading.value[slot] = false;
    target.value = '';
  }
}

async function viewSlotDoc(slot: DocumentSlotKey) {
  const doc = docsBySlot.value[slot];
  if (!doc) return;
  try {
    const viewUrl = await ApiClient.getDocumentViewUrl(doc);
    if (viewUrl.startsWith('data:')) {
      const win = window.open();
      if (win) {
        win.document.write(`<iframe src="${viewUrl}" frameborder="0" style="border:0;width:100%;height:100%;" allowfullscreen></iframe>`);
      }
    } else {
      window.open(viewUrl, '_blank', 'noopener,noreferrer');
    }
  } catch (err: any) {
    slotErrors.value[slot] = err.message || 'Could not open document';
  }
}

function archiveToPrevious() {
  const current = docsBySlot.value.agreement;
  if (!current) return;
  if (docsBySlot.value.previous_agreement) {
    const ok = confirm('Replace the existing Previous Agreement with the current Agreement?');
    if (!ok) return;
  }
  docsBySlot.value.previous_agreement = {
    ...current,
    slot: 'previous_agreement',
    label: 'Previous Agreement'
  };
  docsBySlot.value.agreement = null;
  slotNotes.value.previous_agreement = 'Moved from Agreement PDF (old file cleans up on Save)';
  slotNotes.value.agreement = '';
}

function removeSlotDoc(slot: DocumentSlotKey) {
  docsBySlot.value[slot] = null;
  slotErrors.value[slot] = '';
  slotNotes.value[slot] = '';
}

async function handleSubmit() {
  if (!form.value.start_date || !form.value.end_date) {
    alert('Please enter valid lease start and end dates in dd/mm/yyyy format.');
    return;
  }

  if (new Date(form.value.end_date) <= new Date(form.value.start_date)) {
    alert('Rental end date must be strictly after the start date.');
    return;
  }

  if (isAnyUploading.value) {
    alert('Please wait for document uploads to finish.');
    return;
  }

  const docsList = Object.values(docsBySlot.value).filter((d): d is LeaseDocument => Boolean(d));
  const primaryDoc = docsBySlot.value.agreement || docsList[0] || null;

  await store.saveLease({
    id: store.editingLease?.id,
    ...form.value,
    documents: docsList,
    document_name: primaryDoc?.fileName || null,
    document_url: primaryDoc?.key || primaryDoc?.url || null
  });
}
</script>

<style scoped>
.lease-form-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}

.full-width {
  grid-column: 1 / -1;
}

/* Increment Toggle Box */
.increment-box {
  background: var(--bg-hover, #f8fafc);
  border: 1px solid var(--border-color, #e2e8f0);
  border-radius: var(--radius-md, 8px);
  padding: 14px;
}

.increment-main-label {
  display: block;
  font-size: 13.5px;
  font-weight: 600;
  margin-bottom: 10px;
  color: var(--text-main, #0f172a);
}

.increment-type-toggle {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.toggle-btn {
  flex: 1;
  padding: 8px 12px;
  border-radius: var(--radius-md, 6px);
  border: 1px solid var(--border-color, #cbd5e1);
  background: #ffffff;
  color: var(--text-muted, #64748b);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease-in-out;
}

.toggle-btn:hover {
  background: #f1f5f9;
  color: var(--text-main, #0f172a);
}

.toggle-btn.active {
  background: var(--primary, #2563eb);
  color: #ffffff;
  border-color: var(--primary, #2563eb);
  box-shadow: 0 1px 3px rgba(37, 99, 235, 0.2);
}

.increment-input-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.input-with-affix {
  display: flex;
  align-items: center;
  position: relative;
}

.input-with-affix .input-control {
  width: 100%;
}

.input-with-affix .input-control.with-prefix {
  padding-left: 28px;
}

.affix {
  position: absolute;
  color: var(--text-muted, #64748b);
  font-size: 13.5px;
  font-weight: 600;
  pointer-events: none;
}

.affix.prefix {
  left: 10px;
}

.affix.suffix {
  right: 12px;
}

.hint-text {
  font-size: 12px;
  color: var(--text-muted, #64748b);
  margin-top: 2px;
}

/* 6-Slot Document Vault */
.docs-section {
  background: #f8fafc;
  border: 1px solid var(--border-light, #e2e8f0);
  border-radius: var(--radius-md, 10px);
  padding: 14px;
}

.docs-section-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.docs-security-badge {
  font-size: 11px;
  font-weight: 700;
  color: var(--emerald-text, #059669);
  background: var(--emerald-bg, #ecfdf5);
  border: 1px solid var(--emerald-border, #a7f3d0);
  padding: 3px 9px;
  border-radius: 9999px;
  white-space: nowrap;
}

.docs-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.doc-slot-card {
  background: #ffffff;
  border: 1.5px dashed #cbd5e1;
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  transition: border-color 0.15s ease;
}

.doc-slot-card.slot-filled {
  border-style: solid;
  border-color: var(--primary-border, #bfdbfe);
  background: #fbfdff;
}

.slot-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.slot-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-main, #0f172a);
}

.slot-icon {
  color: var(--primary, #2563eb);
  flex-shrink: 0;
}

.slot-status-pill {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--emerald-text, #059669);
  background: var(--emerald-bg, #ecfdf5);
  padding: 1px 7px;
  border-radius: 9999px;
}

.slot-status-empty {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--text-subtle, #94a3b8);
}

.slot-hint {
  font-size: 11px;
  color: var(--text-muted, #64748b);
}

.slot-upload-drop {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 6px;
  background: #f1f5f9;
  color: #334155;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.slot-upload-drop:hover {
  background: var(--primary-subtle, #eff6ff);
  color: var(--primary, #2563eb);
}

.hidden-file-input {
  display: none;
}

.slot-uploading {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--primary, #2563eb);
  font-weight: 500;
  padding: 6px 0;
}

.slot-file-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.slot-filename {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-main, #0f172a);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.slot-size {
  font-size: 11px;
  color: var(--text-muted, #64748b);
  white-space: nowrap;
}

.slot-note {
  font-size: 10.5px;
  color: var(--emerald-text, #059669);
  font-weight: 600;
}

.slot-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.slot-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 5px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  font-family: var(--font-sans);
}

.slot-btn-primary {
  background: var(--primary-subtle, #eff6ff);
  color: var(--primary, #2563eb);
  border-color: var(--primary-border, #bfdbfe);
}
.slot-btn-primary:hover {
  background: var(--primary, #2563eb);
  color: #ffffff;
}

.slot-btn-light {
  background: #f1f5f9;
  color: #334155;
  border-color: #e2e8f0;
}
.slot-btn-light:hover {
  background: #e2e8f0;
}

.slot-btn-danger {
  background: #fff1f2;
  color: var(--rose-text, #e11d48);
  border-color: #fecdd3;
  margin-left: auto;
}
.slot-btn-danger:hover {
  background: #fecdd3;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.upload-error-msg {
  color: #ef4444;
  font-size: 11.5px;
  font-weight: 500;
}

.calculation-preview {
  background: #f8fafc;
  border: 1px solid var(--border-light, #e2e8f0);
  border-left: 4px solid var(--primary, #2563eb);
  padding: 14px 18px;
  border-radius: var(--radius-md, 8px);
}

.calc-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--primary, #2563eb);
  margin-bottom: 8px;
}

.calc-body {
  display: flex;
  gap: 24px;
  flex-wrap: wrap;
}

.calc-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
}

.calc-item small {
  color: var(--text-muted, #64748b);
}

.calc-item strong {
  color: var(--text-main, #0f172a);
  font-size: 15px;
}

@media (max-width: 680px) {
  .lease-form-grid {
    grid-template-columns: 1fr;
    gap: 14px;
  }
  .docs-grid {
    grid-template-columns: 1fr;
  }
  .calc-body {
    flex-direction: column;
    gap: 8px;
  }
}
</style>
