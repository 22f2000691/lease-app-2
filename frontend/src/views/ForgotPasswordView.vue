<template>
  <div class="auth-page">
    <div class="auth-card card-glass animate-fade-in">
      <div class="auth-header">
        <div class="brand-badge">🔑</div>
        <h2>Recover Your Account</h2>
        <p>Reset your password or look up your login email (User ID)</p>
      </div>

      <div class="recovery-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="tab-btn"
          :class="{ active: activeTab === 'password' }"
          :aria-selected="activeTab === 'password'"
          @click="switchTab('password')"
        >
          Forgot Password
        </button>
        <button
          type="button"
          role="tab"
          class="tab-btn"
          :class="{ active: activeTab === 'email' }"
          :aria-selected="activeTab === 'email'"
          @click="switchTab('email')"
        >
          Forgot User ID
        </button>
      </div>

      <!-- TAB 1: RESET PASSWORD -->
      <div v-if="activeTab === 'password'" class="tab-panel">
        <div v-if="resetSent" class="result-box result-success">
          <div class="result-icon">📬</div>
          <div>
            <strong>Check your email</strong>
            <p>{{ resetMessage }}</p>
            <small>Didn't see it? Check your spam/junk folder or try again in a minute.</small>
          </div>
        </div>

        <form v-else @submit.prevent="handleForgotPassword" class="auth-form">
          <p class="helper-text">
            Enter the email address you registered with. We'll send you a secure link to set a new password.
          </p>

          <div class="form-group">
            <label for="reset-email">Registered Email Address</label>
            <input
              id="reset-email"
              v-model="email"
              type="email"
              class="input-control"
              placeholder="Email address"
              required
            />
          </div>

          <button type="submit" class="btn btn-primary submit-btn" :disabled="loading">
            {{ loading ? 'Sending Reset Link...' : 'Send Password Reset Link' }}
          </button>
        </form>

        <div v-if="resetSent" class="secondary-actions">
          <button type="button" class="btn btn-light submit-btn" @click="resetSent = false">
            Send to a different email
          </button>
        </div>
      </div>

      <!-- TAB 2: FORGOT USER ID / LOGIN EMAIL -->
      <div v-else class="tab-panel">
        <form @submit.prevent="handleFindAccount" class="auth-form">
          <p class="helper-text">
            Your login User ID is your <strong>registered email address</strong>. Enter the phone number linked to your account to see a masked hint.
          </p>

          <div class="form-group">
            <label for="lookup-phone">Registered Phone Number</label>
            <input
              id="lookup-phone"
              v-model="phone"
              type="tel"
              class="input-control"
              placeholder="Phone number"
              required
            />
          </div>

          <button type="submit" class="btn btn-primary submit-btn" :disabled="lookupLoading">
            {{ lookupLoading ? 'Searching...' : 'Find My Login Email' }}
          </button>
        </form>

        <div v-if="lookupSearched" class="lookup-results">
          <div v-if="matches.length > 0" class="result-box result-success">
            <div class="result-icon">✅</div>
            <div class="matches-content">
              <strong>Account(s) found</strong>
              <ul class="match-list">
                <li v-for="(match, idx) in matches" :key="idx" class="match-item">
                  <span class="masked-email">{{ match.masked_email }}</span>
                  <span class="badge badge-active role-pill">{{ match.role === 'tenant' ? 'Tenant' : 'Landlord' }}</span>
                </li>
              </ul>
              <small>Use the full email address above to sign in or reset your password.</small>
              <button type="button" class="inline-link" @click="switchTab('password')">
                Reset password for this email →
              </button>
            </div>
          </div>

          <div v-else class="result-box result-empty">
            <div class="result-icon">ℹ️</div>
            <div>
              <strong>No matching account found</strong>
              <p>{{ lookupMessage }}</p>
            </div>
          </div>
        </div>
      </div>

      <div class="auth-footer">
        <p><router-link to="/login">← Back to Sign In</router-link></p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ApiClient } from '../api/client';
import { useNotificationStore } from '../stores/notificationStore';

const route = useRoute();
const notify = useNotificationStore();

const activeTab = ref<'password' | 'email'>(route.query.tab === 'email' ? 'email' : 'password');
const email = ref('');
const loading = ref(false);
const resetSent = ref(false);
const resetMessage = ref('');

const phone = ref('');
const lookupLoading = ref(false);
const lookupSearched = ref(false);
const lookupMessage = ref('');
const matches = ref<Array<{ masked_email: string; role: string }>>([]);

watch(
  () => route.query.tab,
  (tab) => {
    if (tab === 'email' || tab === 'password') {
      activeTab.value = tab;
    }
  }
);

function switchTab(tab: 'password' | 'email') {
  activeTab.value = tab;
}

async function handleForgotPassword() {
  loading.value = true;
  try {
    const res = await ApiClient.forgotPassword(email.value);
    resetMessage.value = res.message;
    resetSent.value = true;
    notify.addToast('Password reset request sent', 'success');
  } catch (err: any) {
    notify.addToast(err.message || 'Could not send reset link', 'error');
  } finally {
    loading.value = false;
  }
}

async function handleFindAccount() {
  lookupLoading.value = true;
  lookupSearched.value = false;
  try {
    const res = await ApiClient.findAccountByPhone(phone.value);
    matches.value = res.matches;
    lookupMessage.value = res.message;
    lookupSearched.value = true;
  } catch (err: any) {
    notify.addToast(err.message || 'Could not look up account', 'error');
  } finally {
    lookupLoading.value = false;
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
  max-width: 460px;
  padding: 36px 32px;
  background: #ffffff;
  border-radius: var(--radius-lg);
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35);
}

.auth-header {
  text-align: center;
  margin-bottom: 20px;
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

.recovery-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  background: #f1f5f9;
  padding: 4px;
  border-radius: var(--radius-md);
  margin-bottom: 20px;
}

.tab-btn {
  border: none;
  background: transparent;
  padding: 9px 10px;
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
  min-height: 40px;
}

.tab-btn.active {
  background: #ffffff;
  color: var(--primary);
  box-shadow: var(--shadow-sm);
}

.helper-text {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.45;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.submit-btn {
  width: 100%;
  padding: 11px;
  font-size: 14px;
  margin-top: 4px;
}

.secondary-actions {
  margin-top: 12px;
}

.lookup-results {
  margin-top: 16px;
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

.result-empty {
  background: #f8fafc;
  border: 1px solid var(--border-light);
  color: var(--text-main);
}

.result-icon {
  font-size: 18px;
  line-height: 1.2;
}

.result-box p {
  margin-top: 4px;
}

.result-box small {
  display: block;
  margin-top: 6px;
  opacity: 0.85;
  font-size: 12px;
}

.matches-content {
  flex: 1;
  min-width: 0;
}

.match-list {
  list-style: none;
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.match-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  background: #ffffff;
  border: 1px solid var(--emerald-border);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
}

.masked-email {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-main);
  word-break: break-all;
}

.role-pill {
  font-size: 11px;
  padding: 2px 8px;
}

.inline-link {
  background: none;
  border: none;
  padding: 0;
  margin-top: 8px;
  color: var(--primary);
  font-family: var(--font-sans);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.inline-link:hover {
  text-decoration: underline;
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
