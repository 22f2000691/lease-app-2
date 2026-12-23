<template>
  <div class="auth-page">
    <div class="auth-card card-glass animate-fade-in">
      <div class="auth-header">
        <div class="brand-badge">🔒</div>
        <h2>Set a New Password</h2>
        <p>Choose a strong password for your LeaseTracker account</p>
      </div>

      <!-- Invalid / Expired Link State -->
      <div v-if="linkError" class="state-box">
        <div class="result-box result-error">
          <div class="result-icon">⚠️</div>
          <div>
            <strong>Reset link unavailable</strong>
            <p>{{ linkError }}</p>
          </div>
        </div>
        <router-link to="/forgot-password" class="btn btn-primary submit-btn link-btn">
          Request a New Reset Link
        </router-link>
      </div>

      <!-- Success State -->
      <div v-else-if="done" class="state-box">
        <div class="result-box result-success">
          <div class="result-icon">✅</div>
          <div>
            <strong>Password updated!</strong>
            <p>Your password has been changed. You can now sign in with your new password.</p>
          </div>
        </div>
        <router-link to="/login" class="btn btn-primary submit-btn link-btn">
          Go to Sign In
        </router-link>
      </div>

      <!-- Password Form -->
      <form v-else @submit.prevent="handleReset" class="auth-form">
        <div class="form-group">
          <label for="new-password">New Password</label>
          <input
            id="new-password"
            v-model="newPassword"
            :type="showPassword ? 'text' : 'password'"
            class="input-control"
            placeholder="Min 6 characters"
            minlength="6"
            required
          />
        </div>

        <div class="form-group">
          <label for="confirm-password">Confirm New Password</label>
          <input
            id="confirm-password"
            v-model="confirmPassword"
            :type="showPassword ? 'text' : 'password'"
            class="input-control"
            placeholder="Re-enter new password"
            minlength="6"
            required
          />
        </div>

        <label class="show-toggle">
          <input type="checkbox" v-model="showPassword" />
          <span>Show passwords</span>
        </label>

        <p v-if="validationError" class="validation-error">{{ validationError }}</p>

        <button type="submit" class="btn btn-primary submit-btn" :disabled="loading">
          {{ loading ? 'Updating Password...' : 'Update Password' }}
        </button>
      </form>

      <div class="auth-footer">
        <p><router-link to="/login">← Back to Sign In</router-link></p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ApiClient } from '../api/client';
import { useAuthStore } from '../stores/authStore';
import { useNotificationStore } from '../stores/notificationStore';

const authStore = useAuthStore();
const notify = useNotificationStore();

const recoveryToken = ref('');
const linkError = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const validationError = ref('');
const loading = ref(false);
const done = ref(false);

onMounted(() => {
  const hashStr = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashStr);
  const queryParams = new URLSearchParams(window.location.search);

  const errDesc =
    hashParams.get('error_description') ||
    queryParams.get('error_description') ||
    hashParams.get('error') ||
    queryParams.get('error');

  if (errDesc) {
    linkError.value = decodeURIComponent(errDesc.replace(/\+/g, ' '));
    window.history.replaceState(null, '', window.location.pathname);
    return;
  }

  const token = hashParams.get('access_token') || queryParams.get('access_token') || '';
  if (!token) {
    linkError.value = 'No valid password recovery token found in this link. Please request a new reset email.';
    return;
  }

  recoveryToken.value = token;
  // Remove sensitive token from address bar immediately
  window.history.replaceState(null, '', window.location.pathname);
});

async function handleReset() {
  validationError.value = '';
  if (newPassword.value.length < 6) {
    validationError.value = 'Password must be at least 6 characters long.';
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    validationError.value = 'Passwords do not match.';
    return;
  }

  loading.value = true;
  try {
    const res = await ApiClient.resetPassword(recoveryToken.value, newPassword.value);
    authStore.clearSession();
    ApiClient.setMode('live');
    done.value = true;
    notify.addToast(res.message, 'success');
  } catch (err: any) {
    notify.addToast(err.message || 'Failed to update password', 'error');
    if ((err.message || '').toLowerCase().includes('expired') || (err.message || '').toLowerCase().includes('invalid')) {
      linkError.value = err.message;
    }
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.auth-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at top, #1e293b, #0f172a);
  padding: 24px;
}

.auth-card {
  width: 100%;
  max-width: 440px;
  padding: 36px 32px;
  background: #ffffff;
  border-radius: var(--radius-lg);
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35);
}

.auth-header {
  text-align: center;
  margin-bottom: 24px;
}

.brand-badge {
  font-size: 30px;
  width: 56px;
  height: 56px;
  background: var(--primary-subtle);
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 12px;
}

.auth-header h2 {
  font-size: 22px;
  font-weight: 800;
  color: var(--text-main);
  letter-spacing: -0.02em;
}

.auth-header p {
  font-size: 13.5px;
  color: var(--text-muted);
  margin-top: 4px;
}

.state-box {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.result-box {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px;
  border-radius: var(--radius-md);
  font-size: 13px;
  line-height: 1.45;
}

.result-success {
  background: var(--emerald-bg);
  border: 1px solid var(--emerald-border);
  color: #065f46;
}

.result-error {
  background: var(--rose-bg);
  border: 1px solid var(--rose-border);
  color: #9f1239;
}

.result-icon {
  font-size: 18px;
  line-height: 1.2;
}

.result-box p {
  margin-top: 4px;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.show-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-muted);
  cursor: pointer;
  user-select: none;
}

.validation-error {
  color: var(--rose-text);
  font-size: 13px;
  font-weight: 600;
}

.submit-btn {
  width: 100%;
  padding: 11px;
  font-size: 14px;
  margin-top: 4px;
}

.link-btn {
  text-decoration: none;
}

.auth-footer {
  text-align: center;
  margin-top: 24px;
  font-size: 13px;
  color: var(--text-muted);
}

.auth-footer a {
  color: var(--primary);
  font-weight: 700;
  text-decoration: none;
}

.auth-footer a:hover {
  text-decoration: underline;
}

@media (max-width: 480px) {
  .auth-card {
    padding: 28px 20px;
  }
}
</style>
