import './performance-polyfill';
import './services/gps/gpsBackgroundTask';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { TourProvider } from './components/tour/Tour';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useState, useEffect } from 'react';

import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { supabase } from './supabase';
import { escucharAvisosCompartir } from './services/avisoCompartir';
import HomeScreen from './screens/HomeScreen';
import CatalogoScreen from './screens/CatalogoScreen';
import PerfilScreen from './screens/PerfilScreen';
import RegistroManualScreen from './screens/RegistroManualScreen';
import AdminScreen from './screens/AdminScreen';
import CaminoSantiagoPruebaScreen from './screens/CaminoSantiagoPruebaScreen';
import ViaAppiaPruebaScreen from './screens/ViaAppiaPruebaScreen';
import DolomitasPruebaScreen from './screens/DolomitasPruebaScreen';
import MaestroDesafiosScreen from './screens/MaestroDesafiosScreen';
import MaestroVistaScreen from './screens/MaestroVistaScreen';
import MaestroUXScreen from './screens/MaestroUXScreen';
import MaestroPerfilPreviewScreen from './screens/MaestroPerfilPreviewScreen';
import MaestroMedalleroRealScreen from './screens/MaestroMedalleroRealScreen';
import BrujulaPruebaScreen from './screens/BrujulaPruebaScreen';
import UyuniPruebaScreen from './screens/UyuniPruebaScreen';
import MedellinPruebaScreen from './screens/MedellinPruebaScreen';
import NoruegaPruebaScreen from './screens/NoruegaPruebaScreen';
import FinlandiaPruebaScreen from './screens/FinlandiaPruebaScreen';
import AconcaguaPruebaScreen from './screens/AconcaguaPruebaScreen';
import ElChaltenPruebaScreen from './screens/ElChaltenPruebaScreen';
import LoginScreen from './screens/LoginScreen';
import RankingScreen from './screens/RankingScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import TerminosScreen from './screens/TerminosScreen';
import { LEGAL_VERSION, legalKey, onboardingKey } from './content/legal';
import ResetPasswordScreen from './screens/ResetPasswordScreen';
import DetalleRetoScreen from './screens/DetalleRetoScreen';
import SaludDiagnosticoScreen from './screens/SaludDiagnosticoScreen';
import GpsTrackerScreen from './screens/GpsTrackerScreen';
import MisActividadesScreen from './screens/MisActividadesScreen';
import DetalleActividadScreen from './screens/DetalleActividadScreen';
import KorvaMundiScreen from './screens/KorvaMundiScreen';
import RutaLibreScreen from './screens/RutaLibreScreen';
import useHealthAutoSync from './services/health/useHealthAutoSync';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme/korvaTheme';

// AC? AGRUPAMOS TODO LO DE REACT NATIVE EN UNA SOLA L?NEA Y AGREGAMOS 'View':
import { View, Text, TextInput, Platform, ActivityIndicator } from 'react-native';

// Deshabilitar font scaling globalmente
Text.defaultProps = Text.defaultProps || {};
Text.defaultProps.allowFontScaling = false;
TextInput.defaultProps = TextInput.defaultProps || {};
TextInput.defaultProps.allowFontScaling = false;

const Tab = createBottomTabNavigator();
// Ref de navegación para que el recorrido guiado pueda cambiar de pestaña.
const navigationRef = createNavigationContainerRef();
const Stack = createNativeStackNavigator();

const ADMINS = [
  'korvaventura@gmail.com',
  'fabrialejandrogonzalez@gmail.com',
  'malejo.eche16@gmail.com',
];

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const registrarPushToken = async (userId, pedirPermiso = false) => {
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    // Startup only registers an already-authorized token; no permission wall.
    // Native notification permission remains an independent device choice.
    if (pedirPermiso && existingStatus !== 'granted') {
      finalStatus = (await Notifications.requestPermissionsAsync()).status;
    }
    if (finalStatus !== 'granted') return;

    const token = (await Notifications.getExpoPushTokenAsync({ projectId: 'f433761f-30a0-4bfc-8260-a18e898d2688' })).data;

    await fetch('https://korva-app-production.up.railway.app/usuarios/push-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, push_token: token }),
    });
 } catch (error) {
    console.log('Error registrando push token:', error?.message || error);
  }
};

const chequearPantallas = async (userId, setMostrarTerminos, setMostrarOnboarding) => {
  try {
    const version = await AsyncStorage.getItem(legalKey(userId));
    const onboarding = await AsyncStorage.getItem(onboardingKey(userId));
    setMostrarTerminos(version !== LEGAL_VERSION);
    setMostrarOnboarding(version === LEGAL_VERSION && !onboarding);
  } catch {
    setMostrarTerminos(true); setMostrarOnboarding(false);
  }
};

function HomeTabs({ esAdmin }) {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.surfaceStrong,
        },
        tabBarActiveTintColor: colors.brandOrange,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
      }}
    >
      <Tab.Screen name="Mis Retos" component={HomeScreen} options={{ tabBarLabel: 'Inicio', tabBarIcon: ({ color, size }) => <Ionicons name="compass-outline" color={color} size={size} /> }} />
      <Tab.Screen name="Registrar" component={RegistroManualScreen} options={{ tabBarLabel: 'Registrar', tabBarIcon: ({ color, size }) => <Ionicons name="add-circle-outline" color={color} size={size} /> }} />
      <Tab.Screen name="Catalogo" component={CatalogoScreen} options={{ tabBarLabel: 'Catálogo', tabBarIcon: ({ color, size }) => <Ionicons name="medal-outline" color={color} size={size} /> }} />
      <Tab.Screen name="Ranking" component={RankingScreen} options={{ tabBarLabel: 'Comunidad', tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" color={color} size={size} /> }} />
      <Tab.Screen name="Perfil" component={PerfilScreen} options={{ tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" color={color} size={size} /> }} />
      {esAdmin && (
        <Tab.Screen name="Admin" component={AdminScreen} options={{ tabBarIcon: ({ color, size }) => <Ionicons name="settings-outline" color={color} size={size} /> }} />
      )}
    </Tab.Navigator>
  );
}

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [mostrarTerminos, setMostrarTerminos] = useState(false);
  const [mostrarOnboarding, setMostrarOnboarding] = useState(false);
  const [mostrarReset, setMostrarReset] = useState(false);

  // Salud: sincronización por cuenta solo después de conexión opcional.
  // Va antes de cualquier return para no cambiar el orden de los hooks.
  useHealthAutoSync(!cargando && !mostrarTerminos ? usuario?.id || null : null);

  useEffect(() => escucharAvisosCompartir(navigationRef), []);

  useEffect(() => {
    const handleDeepLink = async (url) => {
      if (!url) return;
      if (url.includes('reset-password') || url.includes('type=recovery')) {
        // Extraer token del URL para pasarlo a Supabase
        try {
          const parsed = new URL(url);
          const token = parsed.searchParams.get('token') || parsed.searchParams.get('token_hash');
          const type = parsed.searchParams.get('type') || 'recovery';
          if (token) {
            // Verificar el token con Supabase para establecer la sesi?n
            await supabase.auth.verifyOtp({ token_hash: token, type });
          }
        } catch (e) {
          console.log('Error parseando token de reset:', e.message);
        }
        setMostrarReset(true);
      }
    };

    Linking.getInitialURL().then(handleDeepLink);
    const subscription = Linking.addEventListener('url', ({ url }) => handleDeepLink(url));

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setUsuario(session?.user ?? null);
      if (session?.user) {
        await chequearPantallas(session.user.id, setMostrarTerminos, setMostrarOnboarding);
        await registrarPushToken(session.user.id);
      }
      setCargando(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      const user = session?.user ?? null;
      setUsuario(user);
      if (event === 'PASSWORD_RECOVERY') {
        setMostrarReset(true);
      } else if (user) {
        setCargando(true);
        await chequearPantallas(user.id, setMostrarTerminos, setMostrarOnboarding);
        await registrarPushToken(user.id);
        setCargando(false);
      } else {
        setMostrarTerminos(false); setMostrarOnboarding(false);
      }
    });

    return () => { subscription.remove(); authListener.subscription.unsubscribe(); };
  }, []);

  const aceptarTerminos = async () => {
    await AsyncStorage.setItem(legalKey(usuario.id), LEGAL_VERSION);
    setMostrarTerminos(false);
    const onboardingVisto = await AsyncStorage.getItem(onboardingKey(usuario.id));
    if (!onboardingVisto) setMostrarOnboarding(true);
  };

  const terminarOnboarding = async () => {
    await AsyncStorage.setItem(onboardingKey(usuario.id), 'true');
    setMostrarOnboarding(false);
  };

  if (cargando) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 36, fontWeight: 'bold', color: colors.text, letterSpacing: 6, marginBottom: 8 }}>KORVA</Text>
        <Text style={{ fontSize: 14, color: colors.textSoft, marginBottom: 32 }}>Cada paso cuenta.</Text>
        <ActivityIndicator color="#FC4C02" size="large" />
      </View>
    );
  }

  if (mostrarReset) {
    return <ResetPasswordScreen onVolver={() => { setMostrarReset(false); setUsuario(null); }} />;
  }

  if (!usuario) {
    return <LoginScreen onLogin={(user) => setUsuario(user)} />;
  }

  if (mostrarTerminos) {
    return <TerminosScreen onAceptar={aceptarTerminos} />;
  }

  if (mostrarOnboarding) {
    return <OnboardingScreen onTerminar={terminarOnboarding} onActivarAvisos={() => registrarPushToken(usuario.id, true)} />;
  }

  const esAdmin = ADMINS.includes(usuario.email?.toLowerCase());

  return (
    <TourProvider navigationRef={navigationRef}>
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="HomeTabs">
          {() => <HomeTabs esAdmin={esAdmin} />}
        </Stack.Screen>
        <Stack.Screen name="DetalleReto" component={DetalleRetoScreen} />
        <Stack.Screen name="GpsTracker" component={GpsTrackerScreen} />
        <Stack.Screen name="MisActividades" component={MisActividadesScreen} />
        <Stack.Screen name="DetalleActividad" component={DetalleActividadScreen} />
        <Stack.Screen name="KorvaMundi">
          {(props) => <KorvaMundiScreen {...props} esAdmin={esAdmin} />}
        </Stack.Screen>
        <Stack.Screen name="RutaLibre" component={RutaLibreScreen} />
        {esAdmin && __DEV__ && <Stack.Screen name="CaminoSantiagoPrueba" component={CaminoSantiagoPruebaScreen} options={{ title: 'Camino · prueba local' }} />}
        {esAdmin && __DEV__ && <Stack.Screen name="ViaAppiaPrueba" component={ViaAppiaPruebaScreen} options={{ title: 'Vía Appia · prueba local' }} />}
        {esAdmin && __DEV__ && <Stack.Screen name="DolomitasPrueba" component={DolomitasPruebaScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="MaestroDesafios" component={MaestroDesafiosScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="MaestroVista" component={MaestroVistaScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="MaestroUX" component={MaestroUXScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="MaestroPerfilPreview" component={MaestroPerfilPreviewScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="MaestroMedalleroReal" component={MaestroMedalleroRealScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="BrujulaPrueba" component={BrujulaPruebaScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="UyuniPrueba" component={UyuniPruebaScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="MedellinPrueba" component={MedellinPruebaScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="NoruegaPrueba" component={NoruegaPruebaScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="FinlandiaPrueba" component={FinlandiaPruebaScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="AconcaguaPrueba" component={AconcaguaPruebaScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="ElChaltenPrueba" component={ElChaltenPruebaScreen} />}
        {esAdmin && __DEV__ && <Stack.Screen name="SaludDiagnostico" component={SaludDiagnosticoScreen} />}
      </Stack.Navigator>
    </NavigationContainer>
    </TourProvider>
  );
}
