<template>
  <div class="dmy-input-wrap">
    <input
      ref="textInputRef"
      :id="id"
      :value="displayValue"
      type="text"
      inputmode="numeric"
      maxlength="10"
      class="input-control dmy-text-input"
      :class="{ 'dmy-invalid': showInvalid }"
      :placeholder="placeholder"
      :required="required"
      autocomplete="off"
      @input="handleTextInput"
      @blur="handleBlur"
    />

    <button
      type="button"
      class="dmy-calendar-btn"
      title="Open calendar picker"
      aria-label="Open calendar picker"
      @click="openPicker"
    >
      <Calendar :size="16" />
    </button>

    <input
      ref="nativePickerRef"
      type="date"
      class="dmy-hidden-native"
      :value="modelValue || ''"
      tabindex="-1"
      aria-hidden="true"
      @change="handleNativeChange"
    />
  </div>
  <small v-if="showInvalid" class="dmy-error">Enter a valid date (dd/mm/yyyy)</small>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { Calendar } from 'lucide-vue-next';
import { isoToDMY, dmyToISO } from '../utils/formatters';

const props = withDefaults(defineProps<{
  modelValue: string;
  id?: string;
  required?: boolean;
  placeholder?: string;
}>(), {
  placeholder: 'dd/mm/yyyy',
  required: false
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const textInputRef = ref<HTMLInputElement | null>(null);
const nativePickerRef = ref<HTMLInputElement | null>(null);
const displayValue = ref(isoToDMY(props.modelValue));
const touched = ref(false);
const isInvalid = ref(false);

const showInvalid = ref(false);

function syncValidity() {
  const el = textInputRef.value;
  const val = displayValue.value.trim();

  if (!val) {
    isInvalid.value = false;
    showInvalid.value = false;
    el?.setCustomValidity('');
    return;
  }

  const iso = dmyToISO(val);
  if (!iso) {
    isInvalid.value = true;
    el?.setCustomValidity('Please enter a valid date in dd/mm/yyyy format');
    showInvalid.value = touched.value;
  } else {
    isInvalid.value = false;
    showInvalid.value = false;
    el?.setCustomValidity('');
  }
}

watch(
  () => props.modelValue,
  (newIso) => {
    const formatted = isoToDMY(newIso);
    if (newIso && formatted && formatted !== displayValue.value) {
      displayValue.value = formatted;
      isInvalid.value = false;
      showInvalid.value = false;
      textInputRef.value?.setCustomValidity('');
    } else if (!newIso && !isInvalid.value) {
      displayValue.value = '';
    }
  }
);

function handleTextInput(e: Event) {
  const input = e.target as HTMLInputElement;
  const raw = input.value.trim();

  // Support pasting YYYY-MM-DD directly
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const dmy = isoToDMY(raw);
    if (dmy) {
      displayValue.value = dmy;
      input.value = dmy;
      emit('update:modelValue', raw);
      syncValidity();
      return;
    }
  }

  // Strip non-digits and auto-insert slashes as dd/mm/yyyy
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  let formatted = digits;
  if (digits.length > 4) {
    formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  } else if (digits.length > 2) {
    formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }

  displayValue.value = formatted;
  input.value = formatted;

  if (!formatted) {
    emit('update:modelValue', '');
  } else if (formatted.length === 10) {
    const iso = dmyToISO(formatted);
    if (iso) {
      emit('update:modelValue', iso);
    } else {
      emit('update:modelValue', '');
    }
  }

  syncValidity();
}

function handleBlur() {
  touched.value = true;
  syncValidity();
}

function openPicker() {
  const picker = nativePickerRef.value;
  if (!picker) return;
  if (typeof (picker as any).showPicker === 'function') {
    try {
      (picker as any).showPicker();
      return;
    } catch {
      // Fallback for browsers blocking programmatic showPicker
    }
  }
  picker.click();
}

function handleNativeChange(e: Event) {
  const iso = (e.target as HTMLInputElement).value;
  if (!iso) return;
  const dmy = isoToDMY(iso);
  if (dmy) {
    displayValue.value = dmy;
    touched.value = true;
    emit('update:modelValue', iso);
    syncValidity();
  }
}
</script>

<style scoped>
.dmy-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.dmy-text-input {
  padding-right: 42px;
  font-variant-numeric: tabular-nums;
}

.dmy-text-input.dmy-invalid {
  border-color: var(--rose-text, #e11d48);
}

.dmy-calendar-btn {
  position: absolute;
  right: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748b);
  border-radius: var(--radius-sm, 6px);
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.dmy-calendar-btn:hover {
  background: #f1f5f9;
  color: var(--primary, #2563eb);
}

.dmy-hidden-native {
  position: absolute;
  right: 6px;
  width: 32px;
  height: 32px;
  opacity: 0;
  pointer-events: none;
}

.dmy-error {
  color: var(--rose-text, #e11d48);
  font-size: 11.5px;
  font-weight: 500;
}
</style>
