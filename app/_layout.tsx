import { Archivo_800ExtraBold } from '@expo-google-fonts/archivo/800ExtraBold';
import { Archivo_900Black } from '@expo-google-fonts/archivo/900Black';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono/700Bold';
import { JetBrainsMono_800ExtraBold } from '@expo-google-fonts/jetbrains-mono/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UFreePreloader } from '../src/components/UFreePreloader';
import { AuthProvider } from '../src/context/AuthContext';
import { OpenFlightProvider, useOpenFlight } from '../src/context/OpenFlightContext';
import { Colors } from '../src/theme/colors';

function RootShell({ fontsReady }: { fontsReady: boolean }) {
  const { isLoaded } = useOpenFlight();
  const [showPreloader, setShowPreloader] = useState(true);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = 'uFree';
    }
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Colors.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="round/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="round/summary/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="transfer" options={{ headerShown: false }} />
        <Stack.Screen name="profile" options={{ headerShown: false }} />
        <Stack.Screen name="live/[code]" options={{ headerShown: false }} />
        <Stack.Screen name="leagues" options={{ headerShown: false }} />
        <Stack.Screen name="tools/measure" options={{ headerShown: false }} />
        <Stack.Screen name="tools/practice" options={{ headerShown: false }} />
      </Stack>
      {showPreloader && (
        <UFreePreloader
          ready={fontsReady && isLoaded}
          onFinished={() => setShowPreloader(false)}
        />
      )}
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Archivo_800ExtraBold,
    Archivo_900Black,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    JetBrainsMono_700Bold,
    JetBrainsMono_800ExtraBold,
  });

  const fontsReady = Boolean(fontsLoaded || fontError);

  return (
    <SafeAreaProvider>
      <OpenFlightProvider>
        <AuthProvider>
          <RootShell fontsReady={fontsReady} />
        </AuthProvider>
      </OpenFlightProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
});
