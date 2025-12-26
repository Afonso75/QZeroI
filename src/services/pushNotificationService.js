import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { CapacitorHttp } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const PRODUCTION_API_URL = 'https://waitless-qzero.com';
const AUTH_TOKEN_KEY = 'qzero_auth_token';
const PENDING_TOKEN_KEY = 'qzero_pending_push_token';
const TOKEN_SAVED_KEY = 'qzero_push_token_saved';
const FCM_PREF_KEY = 'fcm_token';

const getAuthToken = () => {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
};

const getApiUrl = (endpoint) => {
  return Capacitor.isNativePlatform() ? `${PRODUCTION_API_URL}${endpoint}` : endpoint;
};

const nativeFetch = async (url, options = {}) => {
  const fullUrl = getApiUrl(url);
  const authToken = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...options.headers,
  };

  if (Capacitor.isNativePlatform()) {
    try {
      const response = await CapacitorHttp.request({
        url: fullUrl,
        method: options.method || 'GET',
        headers,
        data: options.body ? JSON.parse(options.body) : undefined,
        webFetchExtra: { credentials: 'include' },
      });
      return {
        ok: response.status >= 200 && response.status < 300,
        status: response.status,
        json: async () => response.data,
        text: async () => JSON.stringify(response.data),
      };
    } catch (error) {
      console.error('CapacitorHttp error:', error);
      throw error;
    }
  }

  return fetch(fullUrl, { ...options, credentials: 'include', headers });
};

class PushNotificationService {
  constructor() {
    this.initialized = false;
    this.token = null;
    this.tokenSavedToServer = localStorage.getItem(TOKEN_SAVED_KEY) === 'true';
    this.pendingToken = localStorage.getItem(PENDING_TOKEN_KEY);
    this.listeners = [];
    
    if (Capacitor.isNativePlatform()) {
      setTimeout(() => this.observeNativeToken(), 3000);
    }
  }

  async observeNativeToken(attempt = 1, maxAttempts = 30) {
    const platform = Capacitor.getPlatform();
    
    // Only log every 5 attempts to reduce noise
    if (attempt === 1 || attempt % 5 === 0) {
      console.log(`📱 [${platform}] Polling for FCM token (attempt ${attempt}/${maxAttempts})...`);
    }
    
    try {
      // Try multiple key formats for Capacitor Preferences
      // iOS stores with "CapacitorStorage." prefix internally
      const keysToTry = [
        FCM_PREF_KEY,                           // fcm_token
        `CapacitorStorage.${FCM_PREF_KEY}`,     // CapacitorStorage.fcm_token
      ];
      let token = null;
      let errorInfo = null;

      for (const key of keysToTry) {
        try {
          const result = await Preferences.get({ key });
          if (result.value && result.value.length > 50) {
            token = result.value;
            console.log(`✅ FCM token found with key: ${key}`);
            break;
          }
        } catch (keyError) {
          // Continue trying other keys
        }
      }
      
      // Also check for error stored by native side
      try {
        const errorResult = await Preferences.get({ key: 'CapacitorStorage.fcm_token_error' });
        if (errorResult.value) {
          errorInfo = errorResult.value;
        }
      } catch (e) {}
      
      if (attempt === 1 || attempt % 5 === 0 || token) {
        console.log(`📱 FCM token check:`, {
          hasValue: !!token,
          length: token?.length || 0,
          isFcm: token ? this.isFcmToken(token) : false,
          error: errorInfo || 'none',
          preview: token ? token.substring(0, 30) + '...' : 'null'
        });
      }
      
      if (token && this.isFcmToken(token)) {
        console.log('✅ Valid FCM token found!');
        this.token = token;
        this.setPendingToken(token);
        await this.trySaveToken(token);
        return;
      }
    } catch (error) {
      if (attempt === 1) {
        console.log('📱 Preferences.get error:', error.message);
      }
    }
    
    if (attempt < maxAttempts) {
      // Use exponential backoff with max 10 seconds
      const delay = Math.min(1000 + (attempt * 500), 10000);
      setTimeout(() => this.observeNativeToken(attempt + 1, maxAttempts), delay);
    } else {
      console.log('❌ Max polling attempts reached for FCM token');
      // Try one more time to check for errors
      try {
        const errorResult = await Preferences.get({ key: 'CapacitorStorage.fcm_token_error' });
        if (errorResult.value) {
          console.log('📱 Last FCM error:', errorResult.value);
        }
      } catch (e) {}
    }
  }

  isFcmToken(token) {
    if (!token) return false;
    const isApnsToken = token.length === 64 && /^[0-9A-Fa-f]+$/.test(token);
    return !isApnsToken && token.length > 80;
  }

  setPendingToken(token) {
    this.pendingToken = token;
    if (token) {
      localStorage.setItem(PENDING_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(PENDING_TOKEN_KEY);
    }
  }

  setTokenSaved(saved) {
    this.tokenSavedToServer = saved;
    if (saved) {
      localStorage.setItem(TOKEN_SAVED_KEY, 'true');
      localStorage.removeItem(PENDING_TOKEN_KEY);
    } else {
      localStorage.removeItem(TOKEN_SAVED_KEY);
    }
  }

  async retryPendingToken() {
    const storedToken = localStorage.getItem(PENDING_TOKEN_KEY);
    const alreadySaved = localStorage.getItem(TOKEN_SAVED_KEY) === 'true';
    
    if (storedToken && !alreadySaved) {
      this.pendingToken = storedToken;
      console.log('🔄 Retrying to save pending push token after login');
      await this.trySaveToken(storedToken);
    } else if (!alreadySaved) {
      await this.observeNativeToken();
    }
  }

  async trySaveToken(token) {
    if (!token) return;
    
    // Always save FCM tokens, they may have been refreshed
    // Check if this is a different token than what we had before
    const previousToken = localStorage.getItem('qzero_last_push_token');
    const isSameToken = previousToken === token;
    const alreadySaved = localStorage.getItem(TOKEN_SAVED_KEY) === 'true';
    
    if (isSameToken && alreadySaved) {
      console.log('✅ Push token already saved to server (same token)');
      return;
    }
    
    console.log(`📱 Saving push token (new=${!isSameToken}, length=${token.length})`);
    
    const success = await this.saveTokenToServer(token);
    if (success) {
      localStorage.setItem('qzero_last_push_token', token);
      this.setTokenSaved(true);
      console.log('✅ Push token saved to server');
    }
  }

  async init() {
    if (this.initialized) return;
    if (!Capacitor.isNativePlatform()) {
      console.log('📱 Push notifications only available on native platforms');
      return;
    }

    try {
      const permStatus = await PushNotifications.checkPermissions();
      
      if (permStatus.receive === 'prompt') {
        const newStatus = await PushNotifications.requestPermissions();
        if (newStatus.receive !== 'granted') {
          console.log('❌ Push notification permission denied');
          return;
        }
      } else if (permStatus.receive !== 'granted') {
        console.log('❌ Push notification permission not granted');
        return;
      }

      await PushNotifications.register();
      this.setupListeners();
      this.initialized = true;
      console.log('✅ Push notifications initialized');
    } catch (error) {
      console.error('❌ Error initializing push notifications:', error);
    }
  }

  setupListeners() {
    PushNotifications.addListener('registration', async (token) => {
      const platform = Capacitor.getPlatform();
      const tokenValue = token.value;
      
      console.log('📱 Push registration callback:', {
        platform,
        length: tokenValue?.length || 0,
        isFcm: this.isFcmToken(tokenValue),
        preview: tokenValue ? tokenValue.substring(0, 30) + '...' : 'null'
      });
      
      if (platform === 'ios') {
        if (!this.isFcmToken(tokenValue)) {
          console.log('📱 iOS: Got APNs token, waiting for FCM token from native...');
          this.observeNativeToken();
          return;
        }
      }
      
      if (this.isFcmToken(tokenValue)) {
        this.token = tokenValue;
        this.setPendingToken(tokenValue);
        await this.trySaveToken(tokenValue);
      }
    });

    PushNotifications.addListener('registrationError', (error) => {
      console.error('❌ Push registration error:', error);
    });

    PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.log('📬 Push notification received:', notification);
      this.notifyListeners('received', notification);
    });

    PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
      console.log('👆 Push notification action performed:', notification);
      this.notifyListeners('actionPerformed', notification);
    });
  }

  async saveTokenToServer(token) {
    try {
      const platform = Capacitor.getPlatform();
      const authToken = getAuthToken();
      
      console.log('📱 Saving push token to server...', {
        platform,
        hasAuthToken: !!authToken,
        tokenLength: token?.length || 0
      });
      
      if (!authToken) {
        console.log('⚠️ No auth token - user not logged in, will retry later');
        return false;
      }
      
      const response = await nativeFetch('/api/push-notifications/register-token', {
        method: 'POST',
        body: JSON.stringify({
          token,
          platform,
          deviceInfo: {
            platform,
            isNative: Capacitor.isNativePlatform(),
          }
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Failed to save push token:', response.status, errorText);
        return false;
      }

      console.log('✅ Push token saved to server successfully!');
      return true;
    } catch (error) {
      console.error('❌ Error saving push token:', error);
      return false;
    }
  }

  async removeTokenFromServer() {
    if (!this.token) return;

    try {
      await nativeFetch('/api/push-notifications/unregister-token', {
        method: 'POST',
        body: JSON.stringify({ token: this.token }),
      });
      
      this.setTokenSaved(false);
      console.log('✅ Push token removed from server');
    } catch (error) {
      console.error('❌ Error removing push token:', error);
    }
  }

  addListener(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  notifyListeners(event, data) {
    this.listeners.forEach(listener => {
      try {
        listener(event, data);
      } catch (error) {
        console.error('Error in push notification listener:', error);
      }
    });
  }

  getToken() {
    return this.token;
  }

  isSupported() {
    return Capacitor.isNativePlatform();
  }

  async getDebugInfo() {
    if (!Capacitor.isNativePlatform()) {
      return { platform: 'web', message: 'Push notifications only work on native platforms' };
    }

    const info = {
      platform: Capacitor.getPlatform(),
      timestamp: new Date().toISOString(),
      token: null,
      tokenError: null,
      debugMeta: null,
    };

    try {
      const tokenResult = await Preferences.get({ key: 'CapacitorStorage.fcm_token' });
      info.token = tokenResult.value ? `${tokenResult.value.substring(0, 40)}... (${tokenResult.value.length} chars)` : null;
    } catch (e) {
      info.token = `Error: ${e.message}`;
    }

    try {
      const errorResult = await Preferences.get({ key: 'CapacitorStorage.fcm_token_error' });
      info.tokenError = errorResult.value || null;
    } catch (e) {}

    try {
      const metaResult = await Preferences.get({ key: 'CapacitorStorage.push_debug_meta' });
      if (metaResult.value) {
        info.debugMeta = JSON.parse(metaResult.value);
      }
    } catch (e) {
      info.debugMeta = `Error: ${e.message}`;
    }

    return info;
  }
}

export const pushNotificationService = new PushNotificationService();
export default pushNotificationService;
