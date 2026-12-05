import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { Text, TextInput } from 'react-native';
import { ThemeProvider as CustomThemeProvider } from '@/contexts/ThemeContext';
import { UserPermissionProvider } from '@/contexts/UserPermissionContext';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useThemeContext } from '@/contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '@/constants/api';

// Attach logged-in username header (x-user-name) to all API requests
if (typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function' && !(globalThis as any).__smartgoldFetchPatched) {
  (globalThis as any).__smartgoldFetchPatched = true;
  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url && url.startsWith(API_BASE_URL)) {
      let username = '';
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const userStr = window.localStorage.getItem('user') || window.sessionStorage.getItem('user');
          if (userStr) {
            const uObj = JSON.parse(userStr);
            username = (uObj.userCode || uObj.UserCode || uObj.userName || uObj.UserName || '').trim();
          }
        } catch (_) {}
      } else {
        try {
          const userStr = await AsyncStorage.getItem('@logged_user');
          if (userStr) {
            const uObj = JSON.parse(userStr);
            username = (uObj.userCode || uObj.UserCode || uObj.userName || uObj.UserName || '').trim();
          }
        } catch (_) {}
      }
      if (username) {
        const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
        if (!headers.has('x-user-name')) {
          headers.set('x-user-name', username);
        }
        return originalFetch(input, { ...init, headers });
      }
    }
    return originalFetch(input, init);
  };
}

// Load Luxury Serif Fonts on Web (Cinzel & Playfair Display)
if (typeof document !== 'undefined') {
  const fontId = 'google-luxury-fonts';
  if (!document.getElementById(fontId)) {
    const link = document.createElement('link');
    link.id = fontId;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800;900&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,600&display=swap';
    document.head.appendChild(link);
  }
}

// Set global font family
const applyGlobalFont = () => {
  const customProps = { style: { fontFamily: 'Cambria' } };

  // @ts-ignore
  if (Text.defaultProps == null) Text.defaultProps = {};
  // @ts-ignore
  Text.defaultProps.style = { ...Text.defaultProps.style, fontFamily: 'Cambria' };

  // @ts-ignore
  if (TextInput.defaultProps == null) TextInput.defaultProps = {};
  // @ts-ignore
  TextInput.defaultProps.style = { ...TextInput.defaultProps.style, fontFamily: 'Cambria' };
};

applyGlobalFont();

export const unstable_settings = {
  initialRouteName: 'login',
};

export default function RootLayout() {
  // Theme hooks cannot be used here because CustomThemeProvider is rendered below
  const colorScheme = useColorScheme();

  return (
    <CustomThemeProvider>
      <UserPermissionProvider>
        <NavigationThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <Stack initialRouteName="login">
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="login" options={{ headerShown: false }} />
            <Stack.Screen name="dashboard" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="class" options={{ headerShown: false }} />
            <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
          </Stack>
          <StatusBar style="auto" />
        </NavigationThemeProvider>
      </UserPermissionProvider>
    </CustomThemeProvider>
  );
}
