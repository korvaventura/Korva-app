import KorvaHelpSheet from '../components/KorvaHelpSheet';
import { RutaLibreCardVista } from '../components/RutaLibreCard';
import useRutaLibre from '../services/useRutaLibre';
import { StatusBar } from 'expo-status-bar';
import { Image, StyleSheet, Text, View, TouchableOpacity, ActivityIndicator, ScrollView, Linking, TextInput, Alert, Modal, Dimensions, KeyboardAvoidingView, Platform, DeviceEventEmitter } from 'react-native';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { leerSesionGpsLocal } from '../services/gps/gpsPersistence';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../supabase';
const { consultarLecturaUsuario } = require('../services/usuarioSeguroApi.cjs');
import CompletadoScreen from './CompletadoScreen';
import TutorialScreen from './TutorialScreen';
import KorvaProgressShare from '../components/KorvaProgressShare';
import MapaRecorrido from './MapaRecorrido';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import { distanciaDeInscripcion } from '../utils/versionDesafio';
import { listarMisActividades } from '../services/actividadesApi';
import { nombreDeporteActividad, nombreFuenteActividad } from '../utils/actividadPresentacion';
import { colors } from '../theme/korvaTheme';
import ComoSumasKmCard from '../components/ComoSumasKmCard';
import IslandiaInvitacion from '../components/IslandiaInvitacion';
import { useTour, useTourScroll, useTourTarget } from '../components/tour/Tour';
import { useI18n, localeForLanguage } from '../i18n/I18nContext';
import { modoInicioTour } from '../services/tour/tourCore';
import useMovimientoPersonal from '../services/useMovimientoPersonal';
import KorvaCompletedShare from '../components/KorvaCompletedShare';
const { formatoKm, urlsFondo } = require('../services/compartirCore');

const BACKEND_URL = 'https://korva-app-production.up.railway.app';

const aplicarMascaraFecha = (texto) => {
  const numeros = texto.replace(/[^0-9]/g, '');
  if (numeros.length <= 2) return numeros;
  if (numeros.length <= 4) return `${numeros.slice(0,2)}/${numeros.slice(2)}`;
  return `${numeros.slice(0,2)}/${numeros.slice(2,4)}/${numeros.slice(4,8)}`;
};
const SCREEN_WIDTH = Dimensions.get('window').width;

const PASOS = [
  { emoji: '📝', title: 'home.step1.title', body: 'home.step1.body' },
  { emoji: '🏃', title: 'home.step2.title', body: 'home.step2.body' },
  { emoji: '🏅', title: 'home.step3.title', body: 'home.step3.body' },
];

const getFrase = (pct, t) => {
  if (pct >= 100) return t('home.progress100');
  if (pct >= 75) return t('home.progress75');
  if (pct >= 50) return t('home.progress50');
  if (pct >= 25) return t('home.progress25');
  return t('home.progressStart');
};

const getSubtitulo = (challengeTitle) => {
  const t = (challengeTitle || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (t.includes('dubrovnik')) return 'Pile Gate → Ploče Gate';
  if (t.includes('andres') || t.includes('san andr')) return 'San Luis → Punta Sur';
  if (t.includes('fuji') || t.includes('monte fuji')) return 'Fujiyoshida → Descenso Meta Final';
  return 'Tolhuin → Ushuaia';
};

const formatearFechaMeta = (fecha, language) => {
  if (!fecha) return null;
  return new Date(fecha).toLocaleDateString(localeForLanguage(language), { day: 'numeric', month: 'short' });
};

export default function HomeScreen({ navigation }) {
  const { t, language } = useI18n();
  const [challenges, setChallenges] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [alturasAventuras, setAlturasAventuras] = useState({});
  const [anchoAventuras, setAnchoAventuras] = useState(Dimensions.get('window').width - 48);
  const aventurasRef = useRef(null);
  const [conquistaAbierta, setConquistaAbierta] = useState(null);
  const [userId, setUserId] = useState(null);
  const { estado: rutaLibre } = useRutaLibre();
  // Fotos para compartir: se bajan apenas cargan tus desafíos, así al compartir ya están.
  useEffect(() => {
    const titulos = (challenges || []).map((c) => c?.challenge).filter(Boolean);
    if (rutaLibre?.datos?.participacion && !rutaLibre.datos.participacion.abandonado) titulos.push('Islandia');
    titulos.forEach((t) => urlsFondo(t).forEach((u) => Image.prefetch(u).catch(() => {})));
  }, [challenges, rutaLibre?.datos?.participacion?.id]);
  const [completado, setCompletado] = useState(null);
  const [retoCompartir, setRetoCompartir] = useState(null);
  const [mostrarTutorial, setMostrarTutorial] = useState(false);
  const [modalInfoVisible, setModalInfoVisible] = useState(false);
  const [modalInfoChallenge, setModalInfoChallenge] = useState('');
  const [nombre, setNombre] = useState('');
  const [nombreCompartir, setNombreCompartir] = useState('');
  const [bannerVisible, setBannerVisible] = useState(false);
  const [bannerCerrado, setBannerCerrado] = useState(false); // FIX: estado separado para cerrar manualmente
  const [metaInputs, setMetaInputs] = useState({});
  const [metaVisibles, setMetaVisibles] = useState({});
  const [guardandoMeta, setGuardandoMeta] = useState({});
  const [stravaConectado, setStravaConectado] = useState(false);
  const [stravaHabilitado, setStravaHabilitado] = useState(false);
  const [modalStravaVisible, setModalStravaVisible] = useState(false);
  const [modalStravaProximamente, setModalStravaProximamente] = useState(false);
  const [modalStravaInfoVisible, setModalStravaInfoVisible] = useState(false);
  const [bannerDireccionVisible, setBannerDireccionVisible] = useState(false);
  const [cargandoBib, setCargandoBib] = useState(false);
  const [modalAyudaVisible, setModalAyudaVisible] = useState(false);
  const [retoActivoIndex, setRetoActivoIndex] = useState(0);
  const [modalModalidadVisible, setModalModalidadVisible] = useState(false);
  const [actividadReciente, setActividadReciente] = useState(null);
  const progresoLeido = useRef(false);
  const completadosConocidos = useRef(null);
  const { estado: movimientoPersonal, actualizar: actualizarMovimiento } = useMovimientoPersonal(userId);

  const detectarNuevaFinalizacion = (lista) => {
    const terminales = new Set(['completed', 'shipped', 'cargado']);
    const completadosAhora = new Set(
      lista
        .filter(c => !c.pending && (terminales.has(c.status) || parseFloat(c.porcentaje || 0) >= 100))
        .map(c => c.challenge_id)
        .filter(Boolean)
    );

    // La primera lectura solo establece el estado real del servidor. Así una
    // reinstalación, un logout o un cambio de dispositivo no revive logros históricos.
    if (completadosConocidos.current === null) {
      completadosConocidos.current = completadosAhora;
      return;
    }

    const nuevo = lista.find(c =>
      c.challenge_id &&
      completadosAhora.has(c.challenge_id) &&
      !completadosConocidos.current.has(c.challenge_id)
    );
    completadosConocidos.current = completadosAhora;
    if (nuevo) setCompletado(nuevo);
  };

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session?.user?.id) {
        setUserId(session.user.id);
        try {
          const [visto, ofrecido] = await Promise.all([
            AsyncStorage.getItem(`korva:tour-visto:${session.user.id}`),
            AsyncStorage.getItem(`korva:tour-ofrecido:${session.user.id}`),
          ]);
          const modo = modoInicioTour({ creadoEn: session.user.created_at, visto: visto === '1', ofrecido: ofrecido === '1' });
          if (modo === 'auto') setTimeout(() => { AsyncStorage.setItem(`korva:tour-visto:${session.user.id}`, '1').catch(() => {}); tour.iniciar(); }, 2500);
          else if (modo === 'ofrecer') setOfrecerTour(true);
        } catch (e) {}
        try {
          await AsyncStorage.setItem('tutorial_visto', 'true');
        } catch (e) {}
        setNombreCompartir(session.user.user_metadata?.name || session.user.user_metadata?.full_name || '');
        const metaNombre = session.user.user_metadata?.name?.split(' ')[0] || 
                           session.user.user_metadata?.full_name?.split(' ')[0] || '';
        if (metaNombre) {
          setNombre(metaNombre);
        } else {
          const { data } = await supabase.from('users').select('name').eq('id', session.user.id).single();
          setNombre(data?.name?.split(' ')[0] || '');
          setNombreCompartir(data?.name || '');
        }
      } else {
        setCargando(false);
      }
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (userId) {
        cargarProgreso();
        verificarStrava();
        listarMisActividades().then((lista) => setActividadReciente(lista[0] || null)).catch(() => {});
      }
      const movimiento = DeviceEventEmitter.addListener('korva:movimiento-actualizado', (e) => {
        if (userId && e?.userId === userId) cargarProgreso();
      });
      return () => movimiento.remove();
    }, [userId])
  );

  useEffect(() => {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (url.includes('strava-connected')) {
        cargarProgreso();
        verificarStrava();
        setModalStravaVisible(true);
      }
    });
    return () => subscription.remove();
  }, []);

  const verificarStrava = async () => {
    if (!userId) return;
    try {
      const { data } = await supabase
        .from('users')
        .select('strava_token, strava_habilitado')
        .eq('id', userId)
        .single();
      setStravaConectado(!!data?.strava_token);
      setStravaHabilitado(!!data?.strava_habilitado);
    } catch (e) {}
  };

  const leerEstados = () => supabase
    .from('user_challenges')
    .select('challenge_id,status,completed_at,pausado,numero_bib')
    .eq('user_id', userId);

  const enriquecerEstados = async (lista, lectura = null) => {
    try {
      const { data } = await (lectura || leerEstados());
      const porChallenge = new Map((data || []).map((x) => [x.challenge_id, x]));
      return lista.map((item) => ({ ...item, ...(porChallenge.get(item.challenge_id) || {}) }));
    } catch {
      return lista;
    }
  };

  const cargarProgreso = async () => {
    if (!userId) return;
    try {
      // Al volver a Inicio, conservar las tarjetas mientras se actualizan.
      setCargando(!progresoLeido.current);
      setError(false);
      const lecturaEstados = Promise.resolve(leerEstados()).catch(() => ({ data: null }));
      // La Home nunca espera a Strava para mostrar las cards.
      // Primero lee el progreso ya materializado por el motor; si Strava está conectado,
      // sincroniza después y refresca silenciosamente solo si llegaron datos nuevos.
      const res = await fetch(`${BACKEND_URL}/strava/progreso/${userId}`);
      const data = await res.json();
      const listaBase = Array.isArray(data) ? data : [];
      if (!res.ok || !Array.isArray(data)) throw new Error('No se pudo leer el progreso');
      const lista = await enriquecerEstados(listaBase, lecturaEstados);
      setChallenges(lista);
      detectarNuevaFinalizacion(lista);
      progresoLeido.current = true;
      // Mostrar las tarjetas antes de consultar banners y dirección de envío.
      setCargando(false);

      if (stravaConectado) {
        fetch(`${BACKEND_URL}/strava/actividades/${userId}`)
          .then(r => r.json())
          .then(sync => {
            if (Number(sync?.importadas || 0) > 0) {
              actualizarMovimiento();
              DeviceEventEmitter.emit('korva:actividades-actualizadas');
              return fetch(`${BACKEND_URL}/strava/progreso/${userId}`)
                .then(r => r.json())
                .then(actualizado => {
                  if (Array.isArray(actualizado)) {
                    return enriquecerEstados(actualizado).then((listaActualizada) => {
                      setChallenges(listaActualizada);
                      detectarNuevaFinalizacion(listaActualizada);
                    });
                  }
                });
            }
          })
          .catch(() => {});
      }

      const activos = lista.filter(c => !c.pending);
      const sinKm = activos.some(c => parseFloat(c.km_completados || 0) === 0);
      // FIX: solo mostrar si no fue cerrado manualmente
      if (sinKm && !bannerCerrado) setBannerVisible(true);
      const visibles = {};
      for (const c of activos) {
        if (parseFloat(c.km_completados || 0) === 0 && !c.meta_fecha) {
          const yaVisto = await AsyncStorage.getItem(`meta_preguntada_${c.challenge_id}`);
          if (!yaVisto) visibles[c.challenge_id] = true;
        }
      }
      setMetaVisibles(visibles);

      // Mostrar banner si tiene un reto completado pero sin dirección
      const tieneCompletado = lista.some(c => parseFloat(c.porcentaje || 0) >= 100 && !c.pending);
      if (tieneCompletado && userId) {
        try {
          const resUser = await consultarLecturaUsuario({ supabase, backendUrl: BACKEND_URL, userId, recurso: 'perfil', usarRutasSeguras: process.env.EXPO_PUBLIC_KORVA_SECURE_READS === '1' });
          if (resUser.ok) {
            const dataUser = await resUser.json();
            if (!dataUser?.usuario?.shipping_address) {
              setBannerDireccionVisible(true);
            }
          }
        } catch (e) {} // Si falla, no mostramos el banner para no confundir
      }
    } catch (err) {
      // Un fallo al refrescar no oculta el último progreso disponible.
      if (!progresoLeido.current) setError(true);
    } finally {
      setCargando(false);
    }
  };

  const cerrarBanner = () => {
    setBannerVisible(false);
    setBannerCerrado(true); // FIX: marcar como cerrado para que no vuelva
  };

  const saltarMeta = async (challengeId) => {
    await AsyncStorage.setItem(`meta_preguntada_${challengeId}`, 'true');
    setMetaVisibles(prev => ({ ...prev, [challengeId]: false }));
  };

  const guardarMeta = async (item) => {
    const input = metaInputs[item.challenge_id] || '';
    if (!input) { saltarMeta(item.challenge_id); return; }
    const partes = input.split('/');
    if (partes.length !== 3) { Alert.alert(t('profile.goalFormat'), language === 'en' ? t('profile.goalDateFormatEn') : t('profile.goalDateFormat')); return; }
    const [primero, segundo, anio] = partes.map(Number);
    const dia = language === 'en' ? segundo : primero;
    const mes = language === 'en' ? primero : segundo;
    const fecha = new Date(anio, mes - 1, dia, 12, 0, 0);
    if (isNaN(fecha.getTime())) { Alert.alert(t('profile.invalidDate')); return; }
    if (fecha <= new Date()) { Alert.alert(t('profile.futureDate')); return; }
    setGuardandoMeta(prev => ({ ...prev, [item.challenge_id]: true }));
    try {
      await supabase.from('user_challenges').update({ meta_fecha: fecha.toISOString() })
        .eq('user_id', userId).eq('challenge_id', item.challenge_id);
      await AsyncStorage.setItem(`meta_preguntada_${item.challenge_id}`, 'true');
      setMetaVisibles(prev => ({ ...prev, [item.challenge_id]: false }));
      Alert.alert(t('home.goalSavedTitle'), t('home.goalSavedBody').replace('{date}', input));
    } catch (error) {
      Alert.alert(t('profile.error'), t('profile.goalError'));
    } finally {
      setGuardandoMeta(prev => ({ ...prev, [item.challenge_id]: false }));
    }
  };

  const togglePausar = async (challengeId, pausado) => {
    try {
      const endpoint = pausado ? 'reanudar' : 'pausar';
      await fetch(`${BACKEND_URL}/challenges/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, challenge_id: challengeId }),
      });
      cargarProgreso();
    } catch (e) {
      Alert.alert(t('profile.error'), t('register.challengeUpdateError'));
    }
  };

  const descargarBib = async (tipo, challengeId) => {
    setCargandoBib(tipo);
    try {
      const fetchUrl = challengeId 
        ? `${BACKEND_URL}/usuarios/bib/${userId}?challenge_id=${challengeId}`
        : `${BACKEND_URL}/usuarios/bib/${userId}`;
      const res = await fetch(fetchUrl);
      const data = await res.json();
      if (data.error) { Alert.alert(t('profile.error'), data.error); return; }
      const url = tipo === 'dorsal' ? data.dorsal_url : data.postal_url;
      await Linking.openURL(url);
    } catch (e) {
      Alert.alert(t('profile.error'), t('profile.fileOpenError'));
    } finally {
      setCargandoBib(false);
    }
  };

  const conectarStrava = async () => {
    if (stravaConectado) {
      setModalStravaVisible(true);
      return;
    }
    try {
      const res = await fetch(`${BACKEND_URL}/strava-cupo?userId=${userId}`);
      const data = await res.json();
      if (data.disponible) {
        setModalStravaInfoVisible(true);
      } else if (data.motivo === 'sin_reto') {
        Alert.alert(
          '🔗 Strava disponible',
          t('home.stravaNeedsChallenge')
        );
      } else {
        setModalStravaProximamente(true);
      }
    } catch (e) {
      setModalStravaProximamente(true);
    }
  };

  const cancelarPending = async (challengeId) => {
    try {
      await supabase
        .from('user_challenges')
        .delete()
        .eq('user_id', userId)
        .eq('challenge_id', challengeId)
        .eq('status', 'pending');
      setChallenges(prev => prev.filter(c => !(c.challenge_id === challengeId && c.pending)));
    } catch (e) {
      console.error('Error cancelando pending:', e);
    }
  };

  const conectarStravaConfirmado = () => {
    setModalStravaInfoVisible(false);
    conectarStravaReal();
  };

  const conectarStravaReal = async () => {
    setModalStravaProximamente(false);
    const result = await WebBrowser.openAuthSessionAsync(
      `${BACKEND_URL}/strava/auth?userId=${userId}`,
      'korva://strava-connected'
    );
    if (result.type === 'success' || result.url?.includes('strava-connected')) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      await verificarStrava();
      await cargarProgreso();
      await new Promise(resolve => setTimeout(resolve, 1500));
      await verificarStrava();
      setModalStravaVisible(true);
    }
  };

  const [modalCompartirItem, setModalCompartirItem] = useState(null);
  const scrollRef = useRef(null);
  // Recorrido guiado: elementos que resalta y desplazamiento de esta pantalla.
  const tour = useTour();
  const alDesplazarTour = useTourScroll('Mis Retos', scrollRef);
  const refTourDesafio = useTourTarget('desafio');
  const refTourComoSumas = useTourTarget('comoSumas');
  const [ofrecerTour, setOfrecerTour] = useState(false);
  const iniciarTour = () => { setOfrecerTour(false); if (userId) AsyncStorage.setItem(`korva:tour-visto:${userId}`, '1').catch(() => {}); tour.iniciar(); };
  const actividadesInicioY = useRef(0);
  const movimientoInicioY = useRef(0);

  const compartirProgreso = async (index) => {
    setModalCompartirItem(challengesActivos[index]);
  };

  if (mostrarTutorial) {
    try {
      return <TutorialScreen onTerminar={() => setMostrarTutorial(false)} />;
    } catch (e) {
      // Si crashea el tutorial, lo marcamos como visto y continuamos
      AsyncStorage.setItem('tutorial_visto', 'true').catch(() => {});
      setMostrarTutorial(false);
    }
  }

  if (completado) {
    return (
      <CompletadoScreen
        challenge={completado}
        nombrePersona={nombreCompartir}
        onVolver={() => setCompletado(null)}
        onCargarDireccion={() => {
          setCompletado(null);
          navigation.navigate('Perfil');
        }}
        onVerKorvaMundi={() => {
          setCompletado(null);
          navigation.navigate('KorvaMundi');
        }}
      />
    );
  }

  const estadosTerminales = ['completed', 'shipped', 'cargado'];
  const esTerminado = (c) =>
    !c.pending && (parseFloat(c.porcentaje || 0) >= 100 || estadosTerminales.includes(c.status));
  const fechaOrden = (valor) => {
    const ms = valor ? new Date(valor).getTime() : 0;
    return Number.isFinite(ms) ? ms : 0;
  };

  const participacionLibre = rutaLibre.datos?.userId === userId ? rutaLibre.datos.participacion : null;
  // La invitación a Islandia espera a saber si ya estás inscripto: sin esto aparecía un segundo y se iba.
  const rutaLibreLista = !!userId && rutaLibre.datos?.userId === userId;
  const tieneRutaLibre = !!participacionLibre && !participacionLibre.abandonado;

  const challengesPending = challenges.filter(c => c.pending);
  const challengesEnCurso = challenges
    .filter(c => !c.pending && !esTerminado(c))
    .sort((a, b) => {
      // Home: activos primero, luego pausados. Dentro de cada grupo, el más avanzado primero.
      if (!!a.pausado !== !!b.pausado) return a.pausado ? 1 : -1;
      return parseFloat(b.porcentaje || 0) - parseFloat(a.porcentaje || 0);
    });
  const challengesCompletados = challenges
    .filter(esTerminado)
    // Último completado arriba; el primero que terminó va quedando al fondo.
    .sort((a, b) => fechaOrden(b.completed_at) - fechaOrden(a.completed_at));
  const challengesActivos = [...challengesEnCurso, ...(tieneRutaLibre ? [{
    id: participacionLibre.id, challenge_id: 'islandia-libre', challenge: 'Islandia', libre: true,
    participacion: participacionLibre, pausado: participacionLibre.pausado, porcentaje: participacionLibre.porcentaje,
    km_completados: participacionLibre.km, distancia_total: 1400,
  }] : [])];
  const retoVisibleIndex = Math.min(retoActivoIndex, Math.max(0, challengesActivos.length - 1));
  const movimientoPrimero = !challengesEnCurso.some(c => !c.pausado);


  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      onScroll={alDesplazarTour}
      scrollEventThrottle={64}
    >
      {ofrecerTour && (
        <View style={styles.ofertaTour}>
          <Text style={styles.ofertaTourTxt}>{t('home.quickTour')}</Text>
          <View style={styles.ofertaTourAcciones}>
            <TouchableOpacity onPress={() => { setOfrecerTour(false); if (userId) AsyncStorage.setItem(`korva:tour-ofrecido:${userId}`, '1').catch(() => {}); }} hitSlop={8}>
              <Text style={styles.ofertaTourNo}>{t('home.notNow')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={iniciarTour} hitSlop={8}><Text style={styles.ofertaTourSi}>{t('home.takeTour')} ›</Text></TouchableOpacity>
          </View>
        </View>
      )}
      {/* Banner dirección — para completados sin dirección */}
      {bannerDireccionVisible && (
        <View style={[styles.bannerStrava, { borderLeftColor: colors.brandOrange, backgroundColor: '#1A0D00' }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerStravaTitulo}>{t('home.shippingAddressTitle')}</Text>
            <Text style={styles.bannerStravaDesc}>{t('home.shippingAddressBody')}</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Perfil')}>
              <Text style={styles.bannerStravaBtn}>{t('home.goToProfile')}</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={() => setBannerDireccionVisible(false)} style={{ padding: 4 }}>
            <Text style={{ color: '#4a6a8a', fontSize: 18 }}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Modal FAQ / Ayuda */}
      <KorvaHelpSheet visible={modalAyudaVisible} onClose={() => setModalAyudaVisible(false)}
        onRecorrido={() => { setModalAyudaVisible(false); setTimeout(iniciarTour, 450); }} />

      {/* Modal Próximamente Strava */}
      {/* Modal Compartir Progreso */}
      {modalCompartirItem && <KorvaProgressShare
        reto={{ titulo: modalCompartirItem.challenge, km: modalCompartirItem.km_completados, total: modalCompartirItem.distancia_total, challenge_id: modalCompartirItem.challenge_id }}
        onClose={() => setModalCompartirItem(null)}
      />}

      {/* Modal Strava Info — Qué es Strava y cómo conectarlo */}
      <Modal visible={modalStravaInfoVisible} transparent animationType="fade" onRequestClose={() => setModalStravaInfoVisible(false)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <View style={styles.modalCard}>
              <Text style={styles.modalEmoji}>🏃</Text>
              <Text style={styles.modalTitulo}>{t('strava.connectTitle')}</Text>
              <Text style={styles.modalSubtitulo}>{t('strava.description')}</Text>
              <View style={styles.modalPaso}>
                <Text style={styles.modalPasoEmoji}>📱</Text>
                <View style={styles.modalPasoInfo}>
                  <Text style={styles.modalPasoTitulo}>{t('strava.noAccount')}</Text>
                  <Text style={styles.modalPasoDesc}>{t('strava.download')}</Text>
                </View>
              </View>
              <View style={styles.modalPaso}>
                <Text style={styles.modalPasoEmoji}>🔗</Text>
                <View style={styles.modalPasoInfo}>
                  <Text style={styles.modalPasoTitulo}>{t('strava.howSync')}</Text>
                  <Text style={styles.modalPasoDesc}>{t('strava.syncDetails')}</Text>
                </View>
              </View>
              <View style={styles.modalPaso}>
                <Text style={styles.modalPasoEmoji}>✅</Text>
                <View style={styles.modalPasoInfo}>
                  <Text style={styles.modalPasoTitulo}>{t('strava.activeAthletes')}</Text>
                  <Text style={styles.modalPasoDesc}>{t('strava.activeChallengeRequired')} 🎉</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.modalBtn} onPress={conectarStravaConfirmado}>
                <Text style={styles.modalBtnText}>{t('strava.connect')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={{ alignItems: 'center', paddingVertical: 12 }} onPress={() => setModalStravaInfoVisible(false)}>
                <Text style={{ color: '#4a6a8a', fontSize: 14 }}>{t('strava.close')}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={modalStravaProximamente} transparent animationType="fade" onRequestClose={() => setModalStravaProximamente(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEmoji}>🔗</Text>
            <Text style={styles.modalTitulo}>{t('strava.pendingTitle')}</Text>
            <Text style={styles.modalSubtitulo}>{t('strava.pendingDescription')}</Text>
            <View style={styles.modalPaso}>
              <Text style={styles.modalPasoEmoji}>⚙️</Text>
              <View style={styles.modalPasoInfo}>
                <Text style={styles.modalPasoTitulo}>{t('strava.limitTitle')}</Text>
                <Text style={styles.modalPasoDesc}>{t('strava.limitDescription')}</Text>
              </View>
            </View>
            <View style={styles.modalPaso}>
              <Text style={styles.modalPasoEmoji}>📝</Text>
              <View style={styles.modalPasoInfo}>
                <Text style={styles.modalPasoTitulo}>{t('strava.logManually')}</Text>
                <Text style={styles.modalPasoDesc}>{t('strava.manualDetails')}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setModalStravaProximamente(false)}>
              <Text style={styles.modalBtnText}>{t('common.understood')} 👍</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal Strava conectado */}
      <Modal visible={modalStravaVisible} transparent animationType="fade" onRequestClose={() => setModalStravaVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEmoji}>🎉</Text>
            <Text style={styles.modalTitulo}>{t('strava.connectedTitle')}</Text>
            <Text style={styles.modalSubtitulo}>{t('strava.connectedIntro')}</Text>
            <View style={styles.modalPaso}>
              <Text style={styles.modalPasoEmoji}>🏃</Text>
              <View style={styles.modalPasoInfo}>
                <Text style={styles.modalPasoTitulo}>{t('strava.logRun')}</Text>
                <Text style={styles.modalPasoDesc}>{t('strava.useNormally')}</Text>
              </View>
            </View>
            <View style={styles.modalPaso}>
              <Text style={styles.modalPasoEmoji}>✅</Text>
              <View style={styles.modalPasoInfo}>
                <Text style={styles.modalPasoTitulo}>{t('strava.activityAuto')}</Text>
                <Text style={styles.modalPasoDesc}>{t('strava.activitiesSync')}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setModalStravaVisible(false)}>
              <Text style={styles.modalBtnText}>{t('strava.gotItRun')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.saludo}>{language === 'en' ? `Hello${nombre ? `, ${nombre}` : ''}! 👋` : `Hola${nombre ? `, ${nombre}` : ''}! 👋`}</Text>
          <Text style={styles.subtitulo}>{movimientoPrimero ? t('home.movement') : t('home.adventures')}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity style={styles.ayudaBtn} onPress={() => setModalAyudaVisible(true)}>
            <Text style={styles.ayudaBtnText}>?</Text>
          </TouchableOpacity>
          {/* Strava ahora vive en la tarjeta "Cómo sumás km". */}
        </View>
      </View>

      {/* Banner pago — FIX: usa cerrarBanner() */}
      {bannerVisible && !cargando && (
        <View style={styles.bannerCard}>
          <View style={styles.bannerHeader}>
            <Text style={styles.bannerTitulo}>{t('home.paymentConfirmed')}</Text>
            <TouchableOpacity onPress={cerrarBanner} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={styles.bannerCerrar}>✕</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.bannerSubtitulo}>{t('home.activeChallengeSteps')}</Text>
          {PASOS.map((paso, i) => (
            <View key={i} style={styles.pasoRow}>
              <Text style={styles.pasoEmoji}>{paso.emoji}</Text>
              <View style={styles.pasoInfo}>
                <Text style={styles.pasoTitulo}>{t(paso.title)}</Text>
                <Text style={styles.pasoDesc}>{t(paso.body)}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {cargando ? (
        <ActivityIndicator size="large" color="#1E6FD9" style={{ marginTop: 40 }} />
      ) : error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorEmoji}>📡</Text>
          <Text style={styles.errorTitulo}>{t('home.noConnection')}</Text>
          <Text style={styles.errorSubtitulo}>{t('home.loadProgressError')}</Text>
          <TouchableOpacity style={styles.reintentarBtn} onPress={cargarProgreso}>
            <Text style={styles.reintentarText}>{t('home.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {/* Pending */}
          {challengesPending.map((item, index) => (
            <View key={`pending-${index}`} style={styles.pendingCard}>
              <Text style={styles.pendingEmoji}>⏳</Text>
              <View style={styles.pendingInfo}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Text style={[styles.pendingTitulo, { flex: 1 }]}>{item.challenge || '—'}</Text>
                  <TouchableOpacity
                    onPress={() => cancelarPending(item.challenge_id)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={{ backgroundColor: '#2a1a1a', borderRadius: 8, padding: 6, marginLeft: 8 }}
                  >
                    <Text style={{ color: colors.brandOrange, fontWeight: 'bold', fontSize: 12 }}>✕</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.pendingModalidad}>{distanciaDeInscripcion(item)} km</Text>
                <Text style={styles.pendingTexto}>{t('home.paymentPending')}</Text>
                {item.link_shopify && (
                  <TouchableOpacity style={styles.pendingBtn} onPress={() => Linking.openURL(item.link_shopify)}>
                    <Text style={styles.pendingBtnText}>{t('home.paymentRetry')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}

          {challengesActivos.length === 0 && rutaLibreLista && (
            <IslandiaInvitacion navigation={navigation} userId={userId} participacion={participacionLibre} />
          )}
          {challengesActivos.length === 0 ? (tieneRutaLibre ? null :
            <View style={styles.emptyCard}>
              <Text style={styles.emptyEmoji}>🏅</Text>
              <Text style={styles.emptyText}>{t('home.nextAdventure')}</Text>
              <Text style={styles.emptySubtext}>{t('home.emptyDescription')}</Text>
              {challengesPending.length === 0 && (
                <TouchableOpacity style={styles.irCatalogoBtn} onPress={() => navigation.navigate('Catalogo')}>
                  <Text style={styles.irCatalogoBtnText}>{t('home.exploreChallenges')}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={{ marginTop: 16 }}
                onPress={() => Alert.alert(t('home.alreadyBoughtTitle'), t('home.alreadyBoughtBody'))}>
                <Text style={{ color: colors.actionBlue, fontSize: 12 }}>{t('home.alreadyBoughtTitle')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            // FIX: selector siempre visible, aunque sea un solo reto
            <>
              {challengesActivos.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.retoTabsScroll}>
                  {challengesActivos.map((item, i) => (
                    <TouchableOpacity
                      key={item.id || item.challenge_id || i}
                      style={[styles.retoTab, i === retoVisibleIndex && styles.retoTabActivo]}
                      onPress={() => { setRetoActivoIndex(i); aventurasRef.current?.scrollTo({ x: i * anchoAventuras, animated: true }); }}
                    >
                      <Text style={[styles.retoTabText, i === retoVisibleIndex && styles.retoTabTextActivo, item.libre && { color: '#78DEC5' }]}>
                        {item.challenge}
                      </Text>
                      {parseFloat(item.porcentaje || 0) >= 100 && <Text style={styles.retoTabBadge}>🏅</Text>}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              <View ref={refTourDesafio} collapsable={false} onLayout={e => setAnchoAventuras(e.nativeEvent.layout.width)}>
                <ScrollView ref={aventurasRef} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
                  onContentSizeChange={() => aventurasRef.current?.scrollTo({ x: retoVisibleIndex * anchoAventuras, animated: false })}
                  style={alturasAventuras[challengesActivos[retoVisibleIndex]?.challenge_id] ? { height: alturasAventuras[challengesActivos[retoVisibleIndex].challenge_id] } : undefined}
                  onMomentumScrollEnd={e => setRetoActivoIndex(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, anchoAventuras)))}>
                  {challengesActivos.map((item, i) => (
                    <View key={item.id || item.challenge_id} style={{ width: anchoAventuras, alignSelf: 'flex-start' }}
                      onLayout={e => { const h = Math.ceil(e.nativeEvent.layout.height); setAlturasAventuras(prev => prev[item.challenge_id] === h ? prev : { ...prev, [item.challenge_id]: h }); }}>
              <RetoCard
                item={item}
                index={i}
                nombre={nombre}
                nombrePersona={nombreCompartir}
                userId={userId}
                navigation={navigation}
                metaVisibles={metaVisibles}
                metaInputs={metaInputs}
                setMetaInputs={setMetaInputs}
                guardandoMeta={guardandoMeta}
                guardarMeta={guardarMeta}
                saltarMeta={saltarMeta}
                compartirProgreso={compartirProgreso}
                onModalidadPress={() => setModalModalidadVisible(true)}
                scrollRef={scrollRef}
                descargarBib={descargarBib}
                togglePausar={togglePausar}
                cargandoBib={cargandoBib}
              />

                    </View>
                  ))}
                </ScrollView>
              </View>




            </>
          )}
        </>
      )}

      {rutaLibreLista && challengesActivos.length > 0 && (
        <IslandiaInvitacion navigation={navigation} userId={userId} participacion={participacionLibre} />
      )}

      {userId && <GpsHomeAction navigation={navigation} />}

      {userId && (
        <View style={styles.movimientoResumen} ref={refTourComoSumas} collapsable={false}>
          <ComoSumasKmCard userId={userId} movimiento={movimientoPersonal} onActualizarMovimiento={actualizarMovimiento}
            stravaConectado={stravaConectado} onStrava={stravaConectado ? () => setModalStravaVisible(true) : conectarStrava}
            navigation={navigation} tieneDesafios={challengesActivos.length > 0} />
        </View>
      )}

      {userId && (
        <View style={styles.movimientoSection} onLayout={(e) => { movimientoInicioY.current = e.nativeEvent.layout.y; }}>

          <View onLayout={(e) => { actividadesInicioY.current = e.nativeEvent.layout.y; }}>
            <Text style={styles.movimientoTitulo}>{t('home.movementActivities')}</Text>
      {actividadReciente && (
        <TouchableOpacity
          style={styles.actividadRecienteCard}
          onPress={() => navigation.navigate('DetalleActividad', { actividad: actividadReciente })}
        >
          <View style={styles.actividadRecienteHeader}>
            <Text style={styles.actividadRecienteEyebrow}>{t('home.recentActivity')}</Text>
            <Text style={styles.actividadRecienteFecha}>
              {actividadReciente.recorded_at ? new Date(actividadReciente.recorded_at).toLocaleDateString(localeForLanguage(language), { day: 'numeric', month: 'short' }) : ''}
            </Text>
          </View>
          <View style={styles.actividadRecienteFila}>
            <View style={{ flex: 1 }}>
              <Text style={styles.actividadRecienteDeporte}>
                {nombreDeporteActividad(actividadReciente.sport_type)}
              </Text>
              <Text style={styles.actividadRecienteFuente}>
                {nombreFuenteActividad(actividadReciente.source)}
              </Text>
            </View>
            <Text style={styles.actividadRecienteKm}>{Number(actividadReciente.distance_km || 0).toFixed(2)} km</Text>
            <Ionicons name="chevron-forward" size={20} color={colors.actionBlue} />
          </View>
        </TouchableOpacity>
      )}

      <TouchableOpacity style={styles.actividadesInicioCard} onPress={() => navigation.navigate('MisActividades')}>
        <View style={{ flex: 1 }}>
          <Text style={styles.actividadesInicioTitulo}>{t('home.myActivities')}</Text>
          <Text style={styles.actividadesInicioDesc}>{t('home.activityHistory')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.actionBlue} />
      </TouchableOpacity>
          </View>
        </View>
      )}

      {!cargando && !error && (
        <KorvaMundiTeaser
          conquistados={challengesCompletados.length + (tieneRutaLibre && participacionLibre.estado === 'completada' ? 1 : 0)}
          enCurso={challengesEnCurso.filter((c) => !c.pausado).length + (tieneRutaLibre && !participacionLibre.pausado && participacionLibre.estado !== 'completada' ? 1 : 0)}
          onPress={() => navigation.navigate('KorvaMundi')}
        />
      )}


      {/* Retos completados — solo lectura */}
      {!error && challengesCompletados.length > 0 && (
        <View style={{ marginTop: 8, marginBottom: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 0, marginBottom: 12 }}>
            <Text style={[styles.seccionTitulo, { flex: 1 }]}><Ionicons name="checkmark-circle-outline" size={18} color={colors.brandOrangeSoft} /> {t('home.completed')}</Text>
          </View>
          {challengesCompletados.map((item, i) => (
            <View key={i} style={styles.completadoCard}>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center' }}
                onPress={() => setConquistaAbierta(conquistaAbierta === item.challenge_id ? null : item.challenge_id)}
                accessibilityRole="button" accessibilityState={{ expanded: conquistaAbierta === item.challenge_id }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.completadoChallenge}>{item.challenge || item.challenge_title || '—'}</Text>
                  <Text style={styles.completadoKm}>{parseFloat(item.km_completados || 0).toFixed(1)} km</Text>
                </View>
                <View style={styles.completedSeal}>
                  <Ionicons name="checkmark" size={18} color={colors.brandOrangeSoft} />
                  <Text style={styles.completedSealText}>100%</Text>
                  <Ionicons name={conquistaAbierta === item.challenge_id ? "chevron-up" : "chevron-down"} size={15} color={colors.textSoft} />
                </View>
              </TouchableOpacity>
              {conquistaAbierta === item.challenge_id && <>
              <View style={styles.completedActions}>
                <TouchableOpacity style={styles.completedAction}
                  onPress={() => navigation.navigate('DetalleReto', { item, userId, nombrePersona: nombreCompartir })}>
                  <Ionicons name="book-outline" size={15} color={colors.textSoft} />
                  <Text style={styles.completedActionText}>{t('home.openStory')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.completedAction}
                  onPress={() => navigation.navigate('DetalleReto', { item, userId, nombrePersona: nombreCompartir, abrirRuta: true })}>
                  <Ionicons name="map-outline" size={15} color={colors.actionBlue} />
                  <Text style={styles.completedActionText}>{t('home.viewRoute')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.completedAction}
                  onPress={() => { setModalInfoChallenge(item.challenge || ''); setModalInfoVisible(true); }}>
                  <Ionicons name="medal-outline" size={15} color={colors.brandOrangeSoft} />
                  <Text style={styles.completedActionText}>{t('home.completeMedalShipping')}</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity style={styles.completedShareBtn} accessibilityRole="button" onPress={() => setRetoCompartir(item)}>
                <Ionicons name="share-outline" size={16} color={colors.brandOrangeSoft} />
                <Text style={styles.completedShareText}>{t('home.shareCompletedChallenge')}</Text>
              </TouchableOpacity>
              </>}
            </View>
          ))}
        </View>
      )}

      {!error && (
        <TouchableOpacity style={styles.actualizarLink} onPress={cargarProgreso} accessibilityRole="button">
          <Text style={styles.actualizarLinkText}>{t('home.autoRefresh')}<Text style={styles.actualizarLinkAccion}>{t('home.refreshNow')}</Text></Text>
        </TouchableOpacity>
      )}

      {/* Modal info completado */}
      <Modal visible={modalInfoVisible} transparent animationType="fade" onRequestClose={() => setModalInfoVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setModalInfoVisible(false)}>
          <View style={[styles.modalCard, { padding: 24 }]}>
            <Text style={{ fontSize: 30, marginBottom: 10, textAlign: 'center' }}>🎁</Text>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: 'bold', textAlign: 'center', marginBottom: 6 }}>{t('home.aboutMedal')}</Text>
            <Text style={{ color: '#6F91B5', fontSize: 12, textAlign: 'center', marginBottom: 16 }}>{modalInfoChallenge}</Text>
            <Text style={{ color: colors.textSoft, fontSize: 13, lineHeight: 20, marginBottom: 12 }}>
              {t('home.shippingPreparing')}
            </Text>
            <Text style={{ color: colors.textSoft, fontSize: 13, lineHeight: 20, marginBottom: 12 }}>
              {t('home.combinedShipment')}
            </Text>
            <Text style={{ color: '#7F96AD', fontSize: 12, lineHeight: 18, marginBottom: 18 }}>
              {t('home.shippingStatusNote')}
            </Text>
            <TouchableOpacity
              style={{ borderWidth: 1, borderColor: '#2A5A8A', borderRadius: 12, padding: 12, alignItems: 'center', marginBottom: 12 }}
              onPress={() => Linking.openURL('https://korva.run/pages/envios')}
            >
              <Text style={{ color: colors.actionBlue, fontWeight: 'bold', fontSize: 13 }}>{t('home.fullShippingInfo')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setModalInfoVisible(false)}>
              <Text style={{ color: '#4a6a8a', textAlign: 'center', fontSize: 13 }}>{t('home.close')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Modal info modalidad */}
      <Modal visible={modalModalidadVisible} transparent animationType="fade" onRequestClose={() => setModalModalidadVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEmoji}>🎯</Text>
            <Text style={styles.modalTitulo}>{t('home.challengeVersionTitle')}</Text>
            <Text style={styles.modalSubtitulo}>{t('home.challengeVersionBody')}</Text>
            <View style={styles.modalPaso}>
              <Text style={styles.modalPasoEmoji}>✅</Text>
              <View style={styles.modalPasoInfo}>
                <Text style={styles.modalPasoTitulo}>{t('home.allCountsTowardGoal')}</Text>
                <Text style={styles.modalPasoDesc}>{t('home.walkRunCycle')}</Text>
              </View>
            </View>
            <View style={styles.modalPaso}>
              <Text style={styles.modalPasoEmoji}>🔄</Text>
              <View style={styles.modalPasoInfo}>
                <Text style={styles.modalPasoTitulo}>{t('home.changeVersionQuestion')}</Text>
                <Text style={styles.modalPasoDesc}>{t('home.changeVersionBody')}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setModalModalidadVisible(false)}>
              <Text style={styles.modalBtnText}>{t('home.understood')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <StatusBar style="light" />
      <KorvaCompletedShare nombrePersona={nombreCompartir} reto={retoCompartir} onClose={() => setRetoCompartir(null)} />
    </ScrollView>
  );
}

// ─── Componente reto individual ──────────────────────────────────
function KorvaMundiTeaser({ conquistados, enCurso, onPress }) {
  const { t } = useI18n();
  const resumen = conquistados === 0 && enCurso === 0
    ? t('home.worldWaiting')
    : `${conquistados} ${t(conquistados === 1 ? 'home.conqueredOne' : 'home.conqueredMany')} · ${enCurso} ${t(enCurso === 1 ? 'home.adventureOne' : 'home.adventureMany')}`;
  return (
    <TouchableOpacity style={styles.korvaMundiCard} onPress={onPress} activeOpacity={0.9}>
      <View style={styles.korvaMundiCopy}>
        <Text style={styles.korvaMundiEyebrow}>{t('home.korvaMundiEyebrow')}</Text>
        <Text style={styles.korvaMundiTitle}>{t('home.worldToConquer')}</Text>
        <Text style={styles.korvaMundiMeta}>{resumen}</Text>
        <View style={styles.korvaMundiLink}>
          <Text style={styles.korvaMundiLinkText}>{t('home.exploreWorld')}</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.brandOrangeSoft} />
        </View>
      </View>
      <View style={styles.korvaMundiGlobe} pointerEvents="none">
        <Svg width="158" height="158" viewBox="0 0 158 158">
          <Circle cx="82" cy="79" r="61" fill="#091E30" stroke="#2C5B7E" strokeWidth="1.2" />
          <Path d="M23 79 C48 58 112 58 141 79 M23 79 C49 101 112 101 141 79 M82 18 C57 43 57 116 82 140 M82 18 C108 44 108 115 82 140" fill="none" stroke="rgba(91,153,202,0.28)" strokeWidth="1" />
          <Path d="M52 43 C60 35 70 35 75 43 C79 49 72 55 66 57 C60 59 60 67 54 68 C47 66 44 57 47 50 Z M92 71 C101 64 114 66 119 76 C123 86 116 96 108 101 C99 105 92 99 89 91 C86 84 86 76 92 71 Z" fill="rgba(76,139,187,0.20)" />
          <Circle cx="111" cy="54" r="4" fill="#FC4C02" />
          <Circle cx="111" cy="54" r="9" fill="none" stroke="rgba(252,76,2,0.22)" strokeWidth="3" />
        </Svg>
        <View style={styles.korvaMundiPlane}><Ionicons name="airplane" size={17} color={colors.textSoft} /></View>
      </View>
    </TouchableOpacity>
  );
}

function GpsHomeAction({ navigation }) {
  const { t } = useI18n();
  const [estadoGps, setEstadoGps] = useState(null);
  useFocusEffect(useCallback(() => {
    let enFoco = true;
    leerSesionGpsLocal().then((sesion) => {
      if (enFoco) setEstadoGps(sesion?.estado ?? null);
    });
    return () => { enFoco = false; };
  }, []));
  const tituloGps = {
    grabando: t('home.gps.recording'),
    pausada: t('home.gps.paused'),
    finalizada: t('home.gps.pending'),
  }[estadoGps];
  return (
    <TouchableOpacity style={styles.gpsHeroAction} onPress={() => navigation.navigate('GpsTracker')} activeOpacity={0.88}>
      <View style={styles.gpsHeroTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.gpsHeroEyebrow}>KORVA GPS</Text>
          <Text style={styles.gpsHeroTitulo}>{tituloGps ?? t('home.gps.start')}</Text>
        </View>
        <View style={styles.gpsHeroStart}>
          <Ionicons name="play" size={14} color={colors.text} />
          <Text style={styles.gpsHeroStartText}>{tituloGps ? t('home.gps.view') : t('home.gps.startShort')}</Text>
        </View>
      </View>

    </TouchableOpacity>
  );
}

function RetoCard({ item, index, nombre, nombrePersona, userId, navigation, metaVisibles, metaInputs, setMetaInputs, guardandoMeta, guardarMeta, saltarMeta, compartirProgreso, onModalidadPress, scrollRef, descargarBib, cargandoBib, togglePausar }) {
  const { t, language } = useI18n();
  if (!item) return null;
  if (item.libre) return (
    <View>
      {/* Islandia con la misma tarjeta que los demás desafíos; verde = ruta libre */}
      <View style={[styles.shareCard, { borderColor: '#32665C' }]}>
        <View style={styles.shareHeader}>
          <Text style={styles.shareKorvaLogo}>{t('home.yourAdventure')}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('profile.shareProgress')} hitSlop={8} style={{ padding: 8 }} onPress={() => compartirProgreso(index)}>
            <Ionicons name="share-outline" size={22} color={colors.actionBlue} />
          </TouchableOpacity>
        </View>
        <Text style={styles.shareChallengeName}>Islandia · Ring Road</Text>
        <View style={styles.heroMetricRow}>
          <Text style={styles.heroKmNumero}>{formatoKm(item.participacion.km)}</Text>
          <Text style={styles.heroKmUnidad}>km</Text>
          <View style={styles.heroPctPill}>
            <Text style={[styles.heroPctText, { color: '#78DEC5' }]}>{Math.floor(Math.min(100, item.participacion.porcentaje || 0))}%</Text>
          </View>
        </View>
        <Text style={styles.heroTotal}>{language === 'en' ? 'of 1,400 km' : 'de 1.400 km'}</Text>
        <View style={styles.heroFooter}>
          <Text style={[styles.heroFooterMuted, { color: '#78DEC5' }]}>
            {item.participacion.estado === 'pausada' ? t('islandia.pausedStatus') : item.participacion.estado === 'completada' ? t('islandia.completedStatus') : t('islandia.noMedalStatus')}
          </Text>
        </View>
        <MapaRecorrido challengeId="3b211caf-ee16-54c8-a93c-343a5eb2d57e" challengeTitle="Islandia · Ring Road"
          kmCompletados={item.participacion.km} distanciaTotal={1400} porcentaje={item.participacion.porcentaje} enTarjeta
          accionDerecha={(
            <TouchableOpacity style={styles.heroHistoriaLink} onPress={() => navigation.navigate('RutaLibre')} activeOpacity={0.72} hitSlop={10}>
              <Text style={styles.heroHistoriaText}>{t('profile.challengeStory')}</Text>
              <Ionicons name="arrow-forward" size={13} color={colors.actionBlue} />
            </TouchableOpacity>
          )} />
      </View>
    </View>
  );
  const challengeId = item.challenge_id;
  const estaPausado = item.pausado || false;
  const estaActivo = item.status === 'active';
  const pct = Math.min(parseFloat(item.porcentaje || 0), 100);
  const estaCompletado = pct >= 100;
  const frase = getFrase(pct, t);
  const mostrarCardMeta = metaVisibles[item.challenge_id];
  const metaFormateada = formatearFechaMeta(item.meta_fecha, language);
  const bordeCard = estaCompletado ? colors.brandOrange : colors.borderSoft;
  const tituloNormalizado = (item.challenge || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const tieneExpedicion = ['fuji', 'dubrovnik', 'san andres', 'fin del mundo'].some(nombre => tituloNormalizado.includes(nombre));

  return (
    <View>

        <View style={[styles.shareCard, { borderColor: bordeCard }]}>
          {/* FIX: header rediseñado — sin colores que parezcan botones */}
          <View style={styles.shareHeader}>
            <Text style={styles.shareKorvaLogo}>{t('home.yourAdventure')}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('profile.shareProgress')} hitSlop={8} style={{ padding: 8 }} onPress={() => compartirProgreso(index)}>
              <Ionicons name="share-outline" size={22} color={colors.actionBlue} />
            </TouchableOpacity>
          </View>
          <Text style={styles.shareChallengeName}>{item.challenge || '—'}</Text>
          <View style={styles.heroMetricRow}>
            <Text style={styles.heroKmNumero}>{formatoKm(item.km_completados || 0)}</Text>
            <Text style={styles.heroKmUnidad}>km</Text>
            <View style={styles.heroPctPill}>
              <Text style={styles.heroPctText}>{pct.toFixed(0)}%</Text>
            </View>
          </View>
          <Text style={styles.heroTotal}>{language === 'en' ? 'of' : 'de'} {Number(item.distancia_total || 0).toFixed(0)} km</Text>
          {!tieneExpedicion && (
            <>
              <View style={styles.shareProgressBar}>
                <View style={[styles.shareProgressFill, { width: `${pct}%` }, estaCompletado && styles.shareProgressFillCompletado]} />
              </View>
              <Text style={styles.shareFrase}>{frase}</Text>
            </>
          )}
          <View style={styles.heroFooter}>
            {metaFormateada
              ? <Text style={styles.shareMetaText}>🎯 {t('home.goalDate')} · {metaFormateada}</Text>
              : <Text style={styles.heroFooterMuted}>{t('home.completeAtYourPace')}</Text>}
            {estaCompletado && <Text style={styles.shareCompletadoBadge}>{t('home.completedBadge')}</Text>}
          </View>
          <MapaRecorrido
            kmCompletados={item.km_completados}
            distanciaTotal={item.distancia_total}
            porcentaje={pct}
            challengeId={item.challenge_id}
            challengeTitle={item.challenge}
            enTarjeta
            accionDerecha={(
              <TouchableOpacity style={styles.heroHistoriaLink} onPress={() => navigation.navigate('DetalleReto', { item, userId, nombrePersona })} activeOpacity={0.72} hitSlop={10}>
                <Text style={styles.heroHistoriaText}>{t('profile.challengeStory')}</Text>
                <Ionicons name="arrow-forward" size={13} color={colors.actionBlue} />
              </TouchableOpacity>
            )}
          />
        </View>


      {mostrarCardMeta && (
        <View style={styles.metaCard}>
          <Text style={styles.metaCardTitulo}>{t('home.whenFinish')}</Text>
          <Text style={styles.metaCardSubtitulo}>{t('home.optionalTrainingGoal')}</Text>
          <View style={styles.metaInputRow}>
            <TextInput
              style={styles.metaInput}
              value={metaInputs[item.challenge_id] || ''}
              onChangeText={v => setMetaInputs(prev => ({ ...prev, [item.challenge_id]: aplicarMascaraFecha(v) }))}
              placeholder={language === 'en' ? 'MM/DD/YYYY' : 'DD/MM/AAAA'}
              placeholderTextColor="#4a6a8a"
              keyboardType="number-pad"
              maxLength={10}
              onFocus={() => {
                setTimeout(() => {
                  scrollRef?.current?.scrollToEnd({ animated: true });
                }, 500);
              }}
            />
            <TouchableOpacity
              style={styles.metaGuardarBtn}
              onPress={() => guardarMeta(item)}
              disabled={guardandoMeta[item.challenge_id]}
            >
              {guardandoMeta[item.challenge_id]
                ? <ActivityIndicator color={colors.text} size="small" />
                : <Text style={styles.metaGuardarBtnText}>{t('profile.saveGoal')}</Text>
              }
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={() => saltarMeta(item.challenge_id)} style={styles.metaSaltarBtn}>
            <Text style={styles.metaSaltarText}>{t('home.skipForNow')}</Text>
          </TouchableOpacity>
        </View>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  completedShareBtn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  completedShareText: { fontSize: 12, fontWeight: '800', color: colors.brandOrangeSoft },
  scroll: { flex: 1, backgroundColor: colors.background },
  container: { padding: 24, paddingTop: 60, paddingBottom: 40 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  saludo: { fontSize: 22, fontWeight: 'bold', color: colors.text, marginBottom: 2 },
  subtitulo: { fontSize: 12, color: colors.textMuted },
  korvaMundiCard: { minHeight: 146, marginTop: 14, marginBottom: 20, borderRadius: 22, overflow: 'hidden', backgroundColor: '#0B2134', borderWidth: 1, borderColor: '#234766', flexDirection: 'row', alignItems: 'stretch' },
  korvaMundiCopy: { flex: 1, zIndex: 2, paddingLeft: 18, paddingVertical: 18, paddingRight: 4, justifyContent: 'center' },
  korvaMundiEyebrow: { color: colors.brandOrangeSoft, fontSize: 9, fontWeight: '900', letterSpacing: 2.3, marginBottom: 7 },
  korvaMundiTitle: { color: colors.text, fontSize: 18, lineHeight: 23, fontWeight: '900', maxWidth: 180 },
  korvaMundiMeta: { color: colors.textMuted, fontSize: 10, marginTop: 6 },
  korvaMundiLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 13 },
  korvaMundiLinkText: { color: colors.brandOrangeSoft, fontSize: 11, fontWeight: '800' },
  korvaMundiGlobe: { position: 'absolute', width: 158, height: 158, right: -35, top: -7, opacity: 0.96 },
  korvaMundiPlane: { position: 'absolute', left: 12, top: 23, transform: [{ rotate: '-18deg' }] },
  bannerStrava: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#0D2A1A',
    borderRadius: 14,
    borderLeftWidth: 4,
    borderLeftColor: colors.brandOrange,
    padding: 16,
    marginBottom: 16,
    gap: 12,
  },
  bannerStravaTitulo: {
    color: colors.text,
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  bannerStravaDesc: {
    color: colors.textSoft,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 8,
  },
  bannerStravaBtn: {
    color: colors.brandOrange,
    fontSize: 13,
    fontWeight: 'bold',
  },
  stravaProximoBtn: { backgroundColor: colors.surfaceStrong, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#2a4a6a' },
  stravaProximoBtnText: { color: '#4a6a8a', fontWeight: 'bold', fontSize: 13 },
  stravaBtn: { backgroundColor: colors.brandOrange, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  stravaBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 13 },
  stravaConectadoBadge: { backgroundColor: '#1a3a1a', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#2a6a2a' },
  stravaConectadoBadgeText: { color: colors.success, fontWeight: 'bold', fontSize: 13 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalCard: { backgroundColor: colors.surfaceStrong, borderRadius: 24, padding: 28, width: '100%', borderWidth: 1, borderColor: colors.brandOrange },
  modalEmoji: { fontSize: 48, textAlign: 'center', marginBottom: 12 },
  modalTitulo: { fontSize: 22, fontWeight: 'bold', color: colors.text, textAlign: 'center', marginBottom: 6 },
  modalSubtitulo: { fontSize: 13, color: colors.textSoft, textAlign: 'center', marginBottom: 24 },
  modalPaso: { flexDirection: 'row', gap: 14, marginBottom: 18, alignItems: 'flex-start' },
  modalPasoEmoji: { fontSize: 24, width: 32 },
  modalPasoInfo: { flex: 1 },
  modalPasoTitulo: { fontSize: 14, fontWeight: 'bold', color: colors.text, marginBottom: 3 },
  modalPasoDesc: { fontSize: 12, color: colors.textSoft, lineHeight: 18 },
  modalBtn: { backgroundColor: colors.brandOrange, paddingVertical: 14, borderRadius: 14, alignItems: 'center', marginTop: 8 },
  modalBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 15 },
  bannerCard: { backgroundColor: colors.surfaceStrong, borderRadius: 20, padding: 20, marginBottom: 20, borderWidth: 1, borderColor: colors.actionBlueStrong },
  bannerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  bannerTitulo: { fontSize: 18, fontWeight: 'bold', color: colors.text },
  bannerCerrar: { fontSize: 18, color: colors.textSoft, paddingHorizontal: 4, paddingVertical: 2 },
  bannerSubtitulo: { fontSize: 13, color: colors.textSoft, marginBottom: 16 },
  pasoRow: { flexDirection: 'row', gap: 12, marginBottom: 12, alignItems: 'flex-start' },
  pasoEmoji: { fontSize: 20, width: 28 },
  pasoInfo: { flex: 1 },
  pasoTitulo: { fontSize: 14, fontWeight: 'bold', color: colors.text, marginBottom: 2 },
  pasoDesc: { fontSize: 12, color: colors.textSoft },
  bannerBtn: { backgroundColor: colors.actionBlueStrong, paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  bannerBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 14 },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  errorCard: { backgroundColor: colors.surfaceStrong, borderRadius: 20, padding: 40, alignItems: 'center', marginTop: 20, borderWidth: 1, borderColor: '#2a3a4a' },
  errorEmoji: { fontSize: 48, marginBottom: 16 },
  errorTitulo: { fontSize: 20, fontWeight: 'bold', color: colors.text, marginBottom: 8 },
  errorSubtitulo: { fontSize: 14, color: colors.textSoft, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  reintentarBtn: { backgroundColor: colors.actionBlueStrong, paddingVertical: 12, paddingHorizontal: 32, borderRadius: 12 },
  reintentarText: { color: colors.text, fontWeight: 'bold', fontSize: 15 },
  pendingCard: { backgroundColor: '#1E2A1A', borderRadius: 16, padding: 18, marginBottom: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 14, borderWidth: 1, borderColor: '#2a4a2a' },
  pendingEmoji: { fontSize: 28 },
  pendingInfo: { flex: 1 },
  pendingTitulo: { fontSize: 15, fontWeight: 'bold', color: colors.text, marginBottom: 2 },
  pendingModalidad: { fontSize: 12, color: colors.textSoft, marginBottom: 6 },
  pendingTexto: { fontSize: 12, color: '#6a8a6a', lineHeight: 18 },
  pendingBtn: { marginTop: 10, backgroundColor: colors.actionBlueStrong, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  pendingBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 12 },
  ayudaBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceStrong, borderWidth: 1, borderColor: '#2a4a6a', alignItems: 'center', justifyContent: 'center' },
  ayudaBtnText: { color: colors.textSoft, fontWeight: 'bold', fontSize: 15 },
  faqItem: { borderBottomWidth: 1, borderBottomColor: '#2a4a6a', paddingVertical: 14 },
  faqHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  faqPregunta: { fontSize: 14, fontWeight: 'bold', color: colors.text, flex: 1, paddingRight: 12 },
  faqChevron: { color: '#4a6a8a', fontSize: 12 },
  faqRespuesta: { fontSize: 13, color: colors.textSoft, lineHeight: 20, marginTop: 10 },
  emptyLogrosRow: { flexDirection: 'row', gap: 8, marginVertical: 16, flexWrap: 'wrap', justifyContent: 'center' },
  emptyLogroItem: { backgroundColor: colors.surfaceStrong, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, fontSize: 12, color: colors.textSoft, fontWeight: 'bold' },
  emptyCard: { backgroundColor: colors.surfaceStrong, borderRadius: 20, padding: 32, alignItems: 'center', marginTop: 20, gap: 8 },
  emptyEmoji: { fontSize: 48, marginBottom: 16 },
  emptyText: { fontSize: 18, fontWeight: 'bold', color: colors.text, marginBottom: 8 },
  emptySubtext: { fontSize: 14, color: colors.textSoft, textAlign: 'center', lineHeight: 20 },
  irCatalogoBtn: { backgroundColor: colors.brandOrange, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14, marginTop: 12 },
  irCatalogoBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 15 },
  retoTabsScroll: { marginBottom: 10 },
  retoTab: { backgroundColor: '#132A42', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, borderWidth: 1, borderColor: '#234766', flexDirection: 'row', alignItems: 'center', gap: 6 },
  retoTabActivo: { backgroundColor: '#183553', borderColor: '#B94A1A' },
  retoTabText: { color: colors.textMuted, fontWeight: '700', fontSize: 12 },
  retoTabTextActivo: { color: '#F8FAFC' },
  retoTabBadge: { fontSize: 13 },
  shareCard: { backgroundColor: '#152F4A', borderRadius: 24, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 18, marginBottom: 0, borderWidth: 1 },
  shareHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 13 },
  // FIX: KORVA y modalidad como texto plano, sin colores de botón
  shareKorvaLogo: { fontSize: 9, fontWeight: '900', color: '#6888A7', letterSpacing: 2.4 },
  shareDeporte: { fontSize: 9, fontWeight: '800', color: colors.actionBlue, letterSpacing: 1.1 },
  sharePctWrapper: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 1 },
  sharePctNumero: { fontSize: 58, fontWeight: '800', color: colors.text, lineHeight: 64 },
  sharePctSymbol: { fontSize: 26, fontWeight: '800', color: colors.brandOrange, marginBottom: 9, marginLeft: 3 },
  shareChallengeName: { fontSize: 22, fontWeight: '900', color: colors.text, marginBottom: 10 },
  shareFrase: { fontSize: 13, color: colors.textSoft, marginBottom: 12, fontStyle: 'italic' },
  shareProgressBar: { height: 7, backgroundColor: '#091725', borderRadius: 4, marginTop: 12, marginBottom: 12, overflow: 'hidden' },
  shareProgressFill: { height: 7, backgroundColor: colors.brandOrange, borderRadius: 4 },
  shareProgressFillCompletado: { backgroundColor: colors.brandOrange },
  shareKmRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6 },
  shareKmText: { fontSize: 17, fontWeight: '800', color: colors.text },
  shareKmTotal: { fontSize: 11, color: colors.textMuted, flex: 1 },
  shareCompletadoBadge: { fontSize: 16 },
  shareMetaText: { fontSize: 11, color: colors.textSoft },
  heroMetricRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 2 },
  heroKmNumero: { color: colors.text, fontSize: 62, lineHeight: 66, fontWeight: '900', letterSpacing: -2.5 },
  heroKmUnidad: { color: colors.textSoft, fontSize: 18, fontWeight: '800', marginLeft: 6, marginBottom: 9 },
  heroPctPill: { marginLeft: 'auto', marginBottom: 8, backgroundColor: '#0D2236', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#284C6E' },
  heroPctText: { color: colors.brandOrange, fontSize: 17, fontWeight: '900' },
  heroTotal: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginTop: 1 },
  heroFooter: { minHeight: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroFooterMuted: { color: '#6888A7', fontSize: 11 },
  gpsHeroAction: { marginTop: 20, marginBottom: 20, minHeight: 78, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.borderStrong },
  gpsHeroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  gpsHeroStart: { height: 42, borderRadius: 21, backgroundColor: colors.brandOrange, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  gpsHeroStartText: { color: colors.text, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  gpsHeroEyebrow: { color: '#6E8BA7', fontSize: 9, fontWeight: '900', letterSpacing: 2.2, marginBottom: 5 },
  gpsHeroTitulo: { color: colors.text, fontSize: 18, fontWeight: '900', lineHeight: 25 },
  gpsHeroDesc: { color: colors.textSoft, fontSize: 11, marginTop: 10 },
  gpsHeroDivider: { height: 1, backgroundColor: '#203D57', marginVertical: 12 },
  gpsHeroHint: { color: colors.textDim, fontSize: 9, lineHeight: 13 },
  heroHistoria: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroHistoriaText: { color: colors.actionBlue, fontSize: 11, fontWeight: '800' },
  heroHistoriaLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scrollCue: { alignSelf: 'center', alignItems: 'center', minHeight: 44, paddingHorizontal: 24, paddingVertical: 10, marginBottom: 12 },
  scrollCueText: { color: colors.textMuted, fontSize: 10, marginBottom: 2 },
  shareFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.background, paddingTop: 12 },
  shareNombre: { fontSize: 12, color: '#4a6a8a', fontWeight: 'bold' },
  shareUrl: { fontSize: 12, color: '#4a6a8a' },
  retoAcciones: { marginTop: 18, marginBottom: 24, borderTopWidth: 1, borderTopColor: '#213C58', paddingTop: 14 },
  historiaLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 7, marginBottom: 10 },
  historiaLinkText: { color: colors.actionBlue, fontSize: 13, fontWeight: '800' },
  accionesSecundarias: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22, paddingVertical: 9 },
  accionSutil: { minHeight: 28, justifyContent: 'center' },
  accionSutilText: { color: colors.textSoft, fontSize: 11, fontWeight: '700' },
  pausaSutil: { alignItems: 'center', paddingTop: 10, marginTop: 4 },
  pausaSutilText: { color: '#6F8298', fontSize: 10, fontWeight: '700' },
    detalleBtn: { backgroundColor: colors.surfaceStrong, borderWidth: 1, borderColor: colors.actionBlueStrong, paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginBottom: 8 },
  detalleBtnText: { color: colors.actionBlueStrong, fontSize: 13, fontWeight: 'bold' },
  compartirBtn: { backgroundColor: colors.background, borderWidth: 1, borderColor: '#2a4a6a', paddingVertical: 10, borderRadius: 12, alignItems: 'center', marginBottom: 8 },
  compartirBtnText: { color: colors.textSoft, fontSize: 13, fontWeight: 'bold' },
  bibRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  bibBtn: { flex: 1, backgroundColor: colors.surfaceStrong, borderRadius: 12, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: colors.brandOrange },
  bibBtnSecundario: { borderColor: colors.actionBlueStrong },
  bibBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 12 },
  completadoCard: { backgroundColor: colors.backgroundDeep, borderRadius: 18, padding: 16, marginHorizontal: 0, marginBottom: 12, borderWidth: 1, borderColor: colors.borderStrong },
  completedSeal: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8, borderRadius: 16, backgroundColor: colors.backgroundDeep },
  completedSealText: { color: colors.brandOrangeSoft, fontSize: 11, fontWeight: '800' },
  completedActions: { flexDirection: 'row', gap: 12, marginTop: 12, paddingTop: 8, borderTopWidth: 1, borderColor: colors.borderSoft },
  completedAction: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 },
  completedActionText: { color: colors.textSoft, fontSize: 12, fontWeight: '700' },
  completadoChallenge: { fontSize: 15, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  completadoKm: { fontSize: 13, color: colors.textSoft },
  completadoBadge: { fontSize: 12, color: colors.success, fontWeight: 'bold' },
  seccionTitulo: { fontSize: 16, fontWeight: 'bold', color: colors.text },
  modolLibreBanner: { backgroundColor: colors.surfaceStrong, borderRadius: 16, padding: 16, flexDirection: 'row', gap: 12, borderLeftWidth: 4, borderLeftColor: colors.actionBlueStrong },
  modoLibreEmoji: { fontSize: 32 },
  modoLibreTitulo: { fontSize: 15, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  modoLibreDesc: { fontSize: 13, color: colors.textSoft, lineHeight: 18, marginBottom: 8 },
  modoLibreBtn: { fontSize: 13, color: colors.brandOrange, fontWeight: 'bold' },
  actividadLibreCard: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.surfaceStrong },
  storyCard: { backgroundColor: colors.background, borderRadius: 20, padding: 28, width: 300, borderWidth: 2, borderColor: colors.brandOrange, alignItems: 'center' },
  storyHeader: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginBottom: 24 },
  storyLogo: { fontSize: 18, fontWeight: 'bold', color: colors.text },
  storyTagline: { fontSize: 12, color: colors.brandOrange, fontWeight: 'bold', letterSpacing: 2 },
  storyPctWrapper: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  storyPctNumero: { fontSize: 72, fontWeight: 'bold', color: colors.text, lineHeight: 80 },
  storyPctSymbol: { fontSize: 28, fontWeight: 'bold', color: colors.brandOrange, marginTop: 16 },
  storyChallenge: { fontSize: 16, fontWeight: 'bold', color: colors.textSoft, marginBottom: 16, textAlign: 'center' },
  storyBar: { height: 6, backgroundColor: colors.surfaceStrong, borderRadius: 3, width: '100%', marginBottom: 8 },
  storyBarFill: { height: 6, backgroundColor: colors.brandOrange, borderRadius: 3 },
  storyKm: { fontSize: 13, color: colors.textSoft, marginBottom: 24 },
  storyFooter: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', borderTopWidth: 1, borderTopColor: colors.surfaceStrong, paddingTop: 12 },
  storyNombre: { fontSize: 13, color: colors.text, fontWeight: 'bold' },
  storyUrl: { fontSize: 13, color: colors.brandOrange },
  movimientoResumen: { marginTop: 2 },
  movimientoSection: { marginHorizontal: 0, marginTop: 14, marginBottom: 6 },
  movimientoTitulo: { color: colors.textSoft, fontSize: 11, fontWeight: '800', letterSpacing: 1.4, marginBottom: 10 },
  actividadRecienteCard: { backgroundColor: 'transparent', borderRadius: 0, paddingVertical: 12, paddingHorizontal: 0, marginBottom: 10, borderBottomWidth: 1, borderColor: colors.borderSoft },
  actividadRecienteHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 9 },
  actividadRecienteEyebrow: { color: '#617184', fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  actividadRecienteFecha: { color: '#617184', fontSize: 11, fontWeight: '600' },
  actividadRecienteFila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actividadRecienteDeporte: { color: colors.text, fontSize: 16, fontWeight: '800' },
  actividadRecienteFuente: { color: colors.textSoft, fontSize: 11, marginTop: 3 },
  actividadRecienteKm: { color: colors.text, fontSize: 18, fontWeight: '800' },
  actividadesInicioCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 4, marginBottom: 10, borderTopWidth: 1, borderTopColor: colors.surfaceStrong },
  actividadesInicioTitulo: { color: colors.textSoft, fontSize: 13, fontWeight: '800' },
  actividadesInicioDesc: { color: colors.textSoft, fontSize: 11, marginTop: 3 },
  gpsInicioCard: { marginHorizontal: 20, marginTop: 4, marginBottom: 14, paddingHorizontal: 15, paddingVertical: 13, minHeight: 72, borderRadius: 18, backgroundColor: '#122A42', borderWidth: 1, borderColor: '#244B70', flexDirection: 'row', alignItems: 'center', gap: 12 },
  gpsInicioIcono: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#173B60', borderWidth: 1, borderColor: '#28577F', alignItems: 'center', justifyContent: 'center' },
  gpsInicioEyebrow: { color: '#6F95BA', fontSize: 8, fontWeight: '800', letterSpacing: 1.8, marginBottom: 2 },
  gpsInicioTitulo: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 2 },
  gpsInicioDesc: { color: '#8FAECC', fontSize: 10, lineHeight: 14 },
  gpsInicioAccion: { height: 34, borderRadius: 17, backgroundColor: colors.brandOrange, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  gpsInicioAccionText: { color: colors.text, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  ofertaTour: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, padding: 14, marginBottom: 14 },
  ofertaTourTxt: { color: colors.text, fontSize: 14, fontWeight: '700' },
  ofertaTourAcciones: { flexDirection: 'row', justifyContent: 'flex-end', gap: 18, marginTop: 8 },
  ofertaTourNo: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  ofertaTourSi: { color: colors.actionBlue, fontSize: 13, fontWeight: '800' },
  actualizarLink: { alignItems: 'center', paddingVertical: 18 },
  actualizarLinkText: { color: colors.textMuted, fontSize: 12 },
  actualizarLinkAccion: { color: colors.actionBlue, fontWeight: '700' },
  actualizarBtn: { marginTop: 8, paddingVertical: 14, borderRadius: 12, borderWidth: 1, borderColor: '#2a4a6a', alignItems: 'center' },
  actualizarBtnText: { color: colors.textSoft, fontSize: 14 },
  metaCard: { backgroundColor: colors.surfaceStrong, borderRadius: 16, padding: 18, marginBottom: 8, borderWidth: 1, borderColor: colors.brandOrange },
  metaCardTitulo: { fontSize: 15, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  metaCardSubtitulo: { fontSize: 12, color: colors.textSoft, marginBottom: 14 },
  metaInputRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  metaInput: { flex: 1, backgroundColor: colors.background, borderRadius: 10, padding: 12, color: colors.text, fontSize: 14, borderWidth: 1, borderColor: '#2a4a6a' },
  metaGuardarBtn: { backgroundColor: colors.brandOrange, borderRadius: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  metaGuardarBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 14 },
  metaSaltarBtn: { alignItems: 'center', paddingVertical: 4 },
  metaSaltarText: { color: '#4a6a8a', fontSize: 12 },
});
