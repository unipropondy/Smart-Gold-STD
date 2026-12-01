import { API_BASE_URL } from '@/constants/api';
import { useUserPermissions } from '@/contexts/UserPermissionContext';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';

// Inject Web CSS to hide native Edge/Chrome password reveal icon
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `
    input::-ms-reveal,
    input::-ms-clear {
      display: none !important;
    }
  `;
  document.head.append(style);
}

interface PremiumInputProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  placeholder: string;
  secureTextEntry?: boolean;
  value: string;
  onChangeText: (text: string) => void;
  autoComplete?: any;
  textContentType?: any;
}

const PremiumInput = ({ icon, placeholder, secureTextEntry, value, onChangeText, autoComplete, textContentType }: PremiumInputProps) => {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const accentGold = '#E6AF2E';
  const iconColor = '#AAA';

  return (
    <View style={[
      styles.inputWrapper,
      { borderColor: isFocused ? accentGold : '#EAEAEA' }
    ]}>
      <Ionicons name={icon} size={18} color={isFocused ? accentGold : iconColor} style={styles.inputIcon} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secureTextEntry && !showPassword}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        placeholder={placeholder}
        placeholderTextColor="#999"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={autoComplete}
        textContentType={textContentType}
        selectionColor={accentGold}
      />
      {secureTextEntry && (
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon} activeOpacity={0.7}>
          <Ionicons name={showPassword ? "eye-outline" : "eye-off-outline"} size={18} color="#999" />
        </TouchableOpacity>
      )}
    </View>
  );
};

// In-memory cache for fast instant login after first lookup
let cachedClientPcName: string | null = null;

// Function to retrieve actual client Windows PC name from local DeviceInfo service (port 5005)
const getClientWindowsPcName = async (): Promise<string | null> => {
  // Return cached PC name immediately if already retrieved
  if (cachedClientPcName) {
    return cachedClientPcName;
  }

  // If running in Electron, use the exposed desktop bridge
  if (typeof window !== 'undefined' && (window as any).desktopAPI?.getComputerName) {
    const directName = (window as any).desktopAPI.getComputerName();
    if (directName) {
      cachedClientPcName = String(directName).trim();
      return cachedClientPcName;
    }
  }

  // On native mobile (e.g. Android APK), bypass local Windows DeviceInfo check
  if (Platform.OS !== 'web') {
    return 'ANDROID_DEVICE';
  }

  // Fast fetch with 1.2-second timeout per candidate
  const fetchWithTimeout = async (url: string, timeoutMs = 1200): Promise<string | null> => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const res = await fetch(url, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = await res.json();
        if (json && json.success && json.computerName) {
          return String(json.computerName).trim();
        }
      }
    } catch (_) { }
    return null;
  };

  // Try 127.0.0.1 first; if not reachable within 1.2s, try localhost
  let detected = await fetchWithTimeout('http://127.0.0.1:5005/system-info', 1200);
  if (!detected) {
    detected = await fetchWithTimeout('http://localhost:5005/system-info', 1200);
  }

  if (detected) {
    cachedClientPcName = detected;
    return detected;
  }

  // If local DeviceInfo service is not reachable, return null (do NOT fall back to Railway hostname)
  return null;
};

export default function LoginScreen() {
  const { setUserSession } = useUserPermissions();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Pre-fetch PC name and load remembered credentials on mount
  React.useEffect(() => {
    getClientWindowsPcName().catch(() => { });
    const loadRemembered = async () => {
      try {
        let rem = '';
        let u = '';
        let p = '';
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          rem = window.localStorage.getItem('remember_me') || '';
          u = window.localStorage.getItem('remembered_username') || '';
          p = window.localStorage.getItem('remembered_password') || '';
        } else {
          rem = (await AsyncStorage.getItem('@remember_me')) || '';
          u = (await AsyncStorage.getItem('@remembered_username')) || '';
          p = (await AsyncStorage.getItem('@remembered_password')) || '';
        }
        if (rem === 'true') {
          setRememberMe(true);
          if (u) setUsername(u);
          if (p) setPassword(p);
        } else if (rem === 'false') {
          setRememberMe(false);
        }
      } catch (_) { }
    };
    loadRemembered();
  }, []);

  const handleLogin = async () => {
    Keyboard.dismiss();
    setErrorMsg('');

    if (!username || !password) {
      setErrorMsg('Please enter both username and password.');
      return;
    }

    setLoading(true);

    // 1. Retrieve actual client Windows PC name from local DeviceInfo service
    const clientPc = await getClientWindowsPcName();

    // 2. Display the retrieved PC name in the browser console
    console.log('%c====================================================', 'color: #E6AF2E; font-weight: bold;');
    console.log('%c💻 RETRIEVED CLIENT PC NAME:', 'color: #E6AF2E; font-size: 15px; font-weight: bold;', clientPc || '(NOT AVAILABLE)');
    console.log('%c====================================================', 'color: #E6AF2E; font-weight: bold;');

    // 3. If local DeviceInfo service is unavailable, show clear error and do NOT proceed
    if (!clientPc) {
      setErrorMsg('Unable to retrieve Windows PC name. Please ensure DeviceInfo service is running.');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password,
          pcName: clientPc,
        })
      });

      const data = await response.json();

      if (data.success) {
        const uCode = data.user?.userCode || username;
        const uName = data.user?.userName || username;
        const uGroup = data.user?.userGroupCode || '';
        const companyData = data.company || {};
        const terminalData = data.terminal || {};

        try {
          await AsyncStorage.setItem('@logged_user', JSON.stringify(data.user || { userCode: uCode, userName: uName, userGroupCode: uGroup }));
          await AsyncStorage.setItem('@user_id', uCode);
          await AsyncStorage.setItem('@user_name', uName);
          await AsyncStorage.setItem('@user_group', uGroup);
          if (terminalData && Object.keys(terminalData).length > 0) {
            await AsyncStorage.setItem('@terminal_config', JSON.stringify(terminalData));
            await AsyncStorage.setItem('@terminal_code', String(terminalData.TerminalCode || terminalData.terminalCode || ''));
            await AsyncStorage.setItem('@terminal_name', String(terminalData.TerminalName || terminalData.terminalName || ''));
            await AsyncStorage.setItem('@computer_name', String(terminalData.ComputerName || terminalData.computerName || ''));
            await AsyncStorage.setItem('@terminal_location', String(terminalData.LocationCode || terminalData.locationCode || ''));
          }
          if (companyData && Object.keys(companyData).length > 0) {
            await AsyncStorage.setItem('@company_config', JSON.stringify(companyData));
            if (companyData.companyId) await AsyncStorage.setItem('@company_id', String(companyData.companyId));
            if (companyData.companyName) await AsyncStorage.setItem('@company_name', companyData.companyName);
            if (companyData.gstPercentage !== undefined) await AsyncStorage.setItem('@company_gst_percentage', String(companyData.gstPercentage));
            if (companyData.locationCode) await AsyncStorage.setItem('@user_location', companyData.locationCode);
            if (companyData.defaultCurrency) await AsyncStorage.setItem('@default_currency', companyData.defaultCurrency);
          }
        } catch (_) { }

        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          try {
            window.localStorage.setItem('userCode', uCode);
            window.localStorage.setItem('userId', uCode);
            window.localStorage.setItem('userName', uName);
            window.localStorage.setItem('userGroup', uGroup);
            window.localStorage.setItem('user', JSON.stringify(data.user || { userCode: uCode, userName: uName, userGroupCode: uGroup }));
            if (terminalData && Object.keys(terminalData).length > 0) {
              window.localStorage.setItem('terminalConfig', JSON.stringify(terminalData));
              window.localStorage.setItem('TerminalCode', String(terminalData.TerminalCode || terminalData.terminalCode || ''));
              window.localStorage.setItem('TerminalName', String(terminalData.TerminalName || terminalData.terminalName || ''));
              window.localStorage.setItem('ComputerName', String(terminalData.ComputerName || terminalData.computerName || ''));
              window.localStorage.setItem('LocationCode', String(terminalData.LocationCode || terminalData.locationCode || ''));
            }
            if (companyData && Object.keys(companyData).length > 0) {
              window.localStorage.setItem('companyConfig', JSON.stringify(companyData));
              if (companyData.gstPercentage !== undefined) window.localStorage.setItem('gstPercentage', String(companyData.gstPercentage));
              if (companyData.locationCode) window.localStorage.setItem('locationCode', companyData.locationCode);
            }

            window.sessionStorage.setItem('userCode', uCode);
            window.sessionStorage.setItem('userId', uCode);
            window.sessionStorage.setItem('userName', uName);
            window.sessionStorage.setItem('userGroup', uGroup);
            window.sessionStorage.setItem('user', JSON.stringify(data.user || { userCode: uCode, userName: uName, userGroupCode: uGroup }));
            if (terminalData && Object.keys(terminalData).length > 0) {
              window.sessionStorage.setItem('terminalConfig', JSON.stringify(terminalData));
              window.sessionStorage.setItem('TerminalCode', String(terminalData.TerminalCode || terminalData.terminalCode || ''));
            }
            if (companyData && Object.keys(companyData).length > 0) {
              window.sessionStorage.setItem('companyConfig', JSON.stringify(companyData));
            }
          } catch (_) { }
        }

        // Handle prompt to set password if new user flag is set
        if (data.changePasswordPrompt) {
          Alert.alert('Notice', 'Please set your password in settings.');
        }

        // Handle Remember Me persistence
        try {
          if (rememberMe) {
            await AsyncStorage.setItem('@remember_me', 'true');
            await AsyncStorage.setItem('@remembered_username', username);
            await AsyncStorage.setItem('@remembered_password', password);
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.localStorage.setItem('remember_me', 'true');
              window.localStorage.setItem('remembered_username', username);
              window.localStorage.setItem('remembered_password', password);
            }
          } else {
            await AsyncStorage.setItem('@remember_me', 'false');
            await AsyncStorage.removeItem('@remembered_username');
            await AsyncStorage.removeItem('@remembered_password');
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.localStorage.setItem('remember_me', 'false');
              window.localStorage.removeItem('remembered_username');
              window.localStorage.removeItem('remembered_password');
            }
          }
        } catch (_) {}

        // Immediately update permissions context with newly authenticated user data before navigating
        await setUserSession(data.user || { userCode: uCode, userName: uName, userGroupCode: uGroup });

        router.replace({ pathname: '/dashboard', params: { username: uCode, userId: uCode } });
      } else {
        setErrorMsg(data.message || 'Invalid Username/Password');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  const accentGold = '#E6AF2E';

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      {/* Luxury Watermark Background */}
      <Image
        source={require('../assets/images/Smart Gold ERP Luxury Branding.png')}
        style={styles.bgImage}
        resizeMode="cover"
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.content}>

        {/* Branding Header */}
        <View style={styles.header}>
          <View style={styles.logoCircle}>
            <Ionicons name="diamond-outline" size={24} color={accentGold} />
          </View>
          <Text style={styles.title}>SMART <Text style={styles.titleBold}>GOLD</Text></Text>
          <Text style={styles.subtitle}>E R P   S O L U T I O N</Text>
        </View>

        {/* Glassmorphic Login Card */}
        <View style={styles.glassCard}>
          <Text style={styles.welcomeText}>Sign In</Text>
          <Text style={styles.welcomeSubtext}>Access your premium dashboard</Text>

          <PremiumInput
            icon="person-outline"
            placeholder="Username"
            value={username}
            onChangeText={setUsername}
            autoComplete="username"
            textContentType="username"
          />

          <View style={{ height: 20 }} />

          <PremiumInput
            icon="lock-closed-outline"
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
          />

          <View style={styles.formOptions}>
            <TouchableOpacity
              style={styles.rememberMe}
              onPress={() => setRememberMe(!rememberMe)}
              activeOpacity={0.7}
            >
              <View style={[styles.checkbox, !rememberMe && { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#D4AF37' }]}>
                {rememberMe && <Ionicons name="checkmark" size={12} color="#111" />}
              </View>
              <Text style={styles.rememberText}>Remember me</Text>
            </TouchableOpacity>
            {/* <TouchableOpacity><Text style={styles.forgotText}>Forgot Password?</Text></TouchableOpacity> */}
          </View>

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <TouchableOpacity style={[styles.loginBtn, Platform.OS === 'web' && { backgroundImage: 'linear-gradient(90deg, #E6AF2E 0%, #B67417 100%)' } as any]} onPress={handleLogin} disabled={loading} activeOpacity={0.8}>
            {loading ? <ActivityIndicator color="#FFF" /> : (
              <>
                <Text style={styles.loginBtnText}>SIGN IN</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFF" style={{ marginLeft: 6 }} />
              </>
            )}
          </TouchableOpacity>
        </View>

      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: Platform.OS === 'web' ? ('100vh' as any) : '100%',
    width: '100%',
    backgroundColor: '#faf9f6',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  bgImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  content: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    padding: 16,
    zIndex: 10,
    marginVertical: 'auto',
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E6AF2E',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#E6AF2E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 5,
  },
  title: {
    fontSize: 22,
    color: '#111',
    letterSpacing: 4,
    fontWeight: '300',
  },
  titleBold: {
    color: '#E6AF2E',
    fontWeight: '700',
  },
  subtitle: {
    color: '#111111ff',
    fontSize: 9,
    marginTop: 6,
    letterSpacing: 3,
  },
  glassCard: {
    width: '100%',
    backgroundColor: '#ffffffba',
    borderRadius: 20,
    padding: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.05,
    shadowRadius: 24,
    elevation: 8,
  } as any,
  welcomeText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111',
    marginBottom: 6,
    textAlign: 'center',
  },
  welcomeSubtext: {
    fontSize: 12,
    color: '#888',
    marginBottom: 24,
    textAlign: 'center',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    backgroundColor: '#FFF',
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 13,
    color: '#111',
    height: '100%',
    outlineStyle: 'none',
  } as any,
  eyeIcon: {
    padding: 8,
  },
  formOptions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 24,
  },
  rememberMe: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    backgroundColor: '#E6AF2E',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  rememberText: {
    fontSize: 11,
    color: '#555',
  },
  forgotText: {
    fontSize: 11,
    color: '#E6AF2E',
    fontWeight: '600',
  },
  loginBtn: {
    backgroundColor: '#E6AF2E',
    height: 44,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: 'bold',
    letterSpacing: 2,
  },
  errorText: {
    color: '#F44336',
    textAlign: 'center',
    marginBottom: 12,
    fontSize: 11,
  },
});
