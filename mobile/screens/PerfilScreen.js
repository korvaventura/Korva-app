import ConexionesSection from '../components/ConexionesSection';
import TerminosScreen from './TerminosScreen';
import KorvaProgressShare from '../components/KorvaProgressShare';
import { ordenarAventurasPerfil } from '../services/aventurasPerfilCore';
import { RutaLibreCardVista } from '../components/RutaLibreCard';
import useRutaLibre from '../services/useRutaLibre';
import KorvaGroups from '../components/KorvaGroups';
import { nombreDeporteActividad, nombreFuenteActividad, iconoDeporteActividad } from '../utils/actividadPresentacion';
import KorvaCompletedShare from '../components/KorvaCompletedShare';
const { formatoKm } = require('../services/compartirCore');
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, Image, TextInput, Alert, ActivityIndicator, Modal, Dimensions, DeviceEventEmitter } from 'react-native';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../supabase';
const { consultarLecturaUsuario } = require('../services/usuarioSeguroApi.cjs');
const { operacionUsuario } = require('../services/usuarioSeguroWrites.cjs');
const { enviarAccionDesafio } = require('../services/accionesDesafioSeguras.cjs');
import { versionDeInscripcion, versionesDelDesafio, distanciaDeVersion, distanciaDeInscripcion, etiquetaVersion, modalidadLegacy } from '../utils/versionDesafio';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '../theme/korvaTheme';
import { useTourScroll, useTourTarget } from '../components/tour/Tour';
import { useI18n } from '../i18n/I18nContext';
import LanguageSelector from '../components/LanguageSelector';
import { localeForLanguage } from '../i18n/I18nContext';

const BACKEND_URL = 'https://korva-app-production.up.railway.app';

const nivelesEn = {
  'Leyenda Viviente': 'Living Legend',
  'Elite Korva': 'Korva Elite',
  Expedicionista: 'Expeditioner',
  'Explorador sin límites': 'Limitless Explorer',
  'Competidor nato': 'Natural Competitor',
  'Forjado en fuego': 'Forged in Fire',
  Atleta: 'Athlete',
  Activado: 'Activated',
  Rookie: 'Rookie',
};
const logrosEn = {
  primeros_10km: 'First 10 km', km_10: 'First 10 km', km_25: '25 km', km_50: '50 km', km_100: '100 km', km_200: '200 km', km_500: '500 km', km_1000: '1,000 km', km_2500: '2,500 km', km_5000: '5,000 km', km_10000: '10,000 km',
  racha_3: '3 days in a row', racha_7: 'One week', racha_14: 'Two weeks', racha_21: 'Three weeks', racha_30: 'One month', racha_60: 'Two months', racha_90: 'Three months', racha_180: 'Six months', racha_365: 'One full year',
  act_1: 'First activity', act_5: '5 activities', act_10: '10 activities', act_25: '25 activities', act_50: '50 activities', act_100: '100 activities', act_250: '250 activities', act_500: '500 activities',
  ch_1: 'First medal', ch_2: 'Double Champion', ch_3: 'Triple Crown', ch_5: 'Korva Legend',
  sem_4: '4 active weeks', sem_8: '8 active weeks', sem_12: '3 active months', sem_26: '6 active months', sem_52: 'One active year', sem_104: 'Two active years',
  multideporte: 'Multisport', corredor_pro: 'Pro Runner', ciclista_pro: 'Pro Cyclist', centenario: 'Centurion',
};
const logrosNombreEn = {
  'Primeros 10km': 'First 10 km', '25 km': '25 km', '50 km': '50 km', '100 km': '100 km', '200 km': '200 km', '500 km': '500 km', '1.000 km': '1,000 km', '2.500 km': '2,500 km', '5.000 km': '5,000 km', '10.000 km': '10,000 km',
  '3 días seguidos': '3 days in a row', 'Una semana': 'One week', 'Dos semanas': 'Two weeks', 'Tres semanas': 'Three weeks', 'Un mes': 'One month', 'Dos meses': 'Two months', 'Tres meses': 'Three months', 'Seis meses': 'Six months', 'Un año entero': 'One full year',
  'Primera actividad': 'First activity', '5 actividades': '5 activities', '10 actividades': '10 activities', '25 actividades': '25 activities', '50 actividades': '50 activities', '100 actividades': '100 activities', '250 actividades': '250 activities', '500 actividades': '500 activities',
  'Primera medalla': 'First medal', 'Doble campeón': 'Double Champion', 'Triple corona': 'Triple Crown', 'Leyenda Korva': 'Korva Legend',
  '4 semanas activas': '4 active weeks', '8 semanas activas': '8 active weeks', '3 meses activo': '3 active months', '6 meses activo': '6 active months', 'Un año activo': 'One active year', 'Dos años activo': 'Two active years',
  Multideporte: 'Multisport', 'Corredor Pro': 'Pro Runner', 'Ciclista Pro': 'Pro Cyclist', Centenario: 'Centurion',
};
const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = SCREEN_WIDTH - 48;

const formatearFecha = (fecha, language) => {
  if (!fecha) return '';
  return new Date(fecha).toLocaleDateString(localeForLanguage(language), { day: 'numeric', month: 'long', year: 'numeric' });
};

const diasEntre = (fecha1, fecha2) => {
  const d1 = new Date(fecha1);
  const d2 = new Date(fecha2);
  return Math.max(1, Math.ceil((d2 - d1) / (1000 * 60 * 60 * 24)));
};

export default function PerfilScreen() {
  const { t, language } = useI18n();
  const [verLegal, setVerLegal] = useState(false);
  const navigation = useNavigation();
  const [usuario, setUsuario] = useState(null);
  const [modalEnvioReto, setModalEnvioReto] = useState(null);
  const [detallesReto, setDetallesReto] = useState({});
  const [progresoCompartir, setProgresoCompartir] = useState(null);
  const [retoCompartir, setRetoCompartir] = useState(null);
  const [stats, setStats] = useState(null);
  const [alturasRetos, setAlturasRetos] = useState({});
  const [userId, setUserId] = useState(null);
  const { estado: rutaLibre, actualizar: actualizarRutaLibre } = useRutaLibre();
  const participacionLibre = rutaLibre.datos?.userId === userId ? rutaLibre.datos.participacion : null;
  const tieneRutaLibre = !!participacionLibre && !participacionLibre.abandonado;
  const scrollRef = useRef(null);
  // Recorrido guiado: actividades (borrar duplicados) y dirección de envío.
  const alDesplazarTour = useTourScroll('Perfil', scrollRef);
  const refTourActividades = useTourTarget('actividades');
  const refTourDireccion = useTourTarget('direccion');
  const refTourStrava = useTourTarget('strava');
  const direccionY = useRef(0);
  const actividadesY = useRef(0);
  const [editandoNombre, setEditandoNombre] = useState(false);
  const [nombreEditado, setNombreEditado] = useState('');
  const [nivel, setNivel] = useState(null);
  const [insignias, setInsignias] = useState([]);
  const [insigniasProgreso, setInsigniasProgreso] = useState({});
  const [actividades, setActividades] = useState([]);
  const [mostrarTodasActividades, setMostrarTodasActividades] = useState(false);
  const [editandoDireccion, setEditandoDireccion] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [inscripcionesActivas, setInscripcionesActivas] = useState([]);
  const aventurasPerfil = ordenarAventurasPerfil(inscripcionesActivas, participacionLibre);
  const [retoIndex, setRetoIndex] = useState(0);
  const [cambiandoModalidad, setCambiandoModalidad] = useState(false);
  const [metaFecha, setMetaFecha] = useState({});
  const [editandoMeta, setEditandoMeta] = useState({});
  const [inputMeta, setInputMeta] = useState({});
  const [guardandoMeta, setGuardandoMeta] = useState({});
  const [modalStravaVisible, setModalStravaVisible] = useState(false);
  const [modalStravaProximamente, setModalStravaProximamente] = useState(false);
  const [cargandoBib, setCargandoBib] = useState(false);

  const [modalStravaInfoVisible, setModalStravaInfoVisible] = useState(false);
  const [modalCambioModalidad, setModalCambioModalidad] = useState(null);
  const [stravaHabilitado, setStravaHabilitado] = useState(false);
  // FIX: referencia incluida en el estado inicial
  const [formDireccion, setFormDireccion] = useState({
    nombre: '', direccion: '', referencia: '', ciudad: '', provincia: '', codigo_postal: '', pais: '', telefono: '', documento: '', indicaciones: '',
  });
  const [busquedaDireccion, setBusquedaDireccion] = useState('');
  const [sugerenciasDireccion, setSugerenciasDireccion] = useState([]);
  const [buscandoDireccion, setBuscandoDireccion] = useState(false);
  const [direccionConfirmada, setDireccionConfirmada] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.id) {
        setUserId(session.user.id);

      }
    });
  }, []);

  useEffect(() => {
    if (userId) {
      cargarPerfil();
      cargarActividades();
      cargarInscripcionesActivas();
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      if (userId) {
        cargarPerfil();
        cargarActividades();
        cargarInscripcionesActivas();
      } else {
        supabase.auth.getSession().then(({ data: { session } }) => {
          if (session?.user?.id) setUserId(session.user.id);
        });
      }
      const movimiento = DeviceEventEmitter.addListener('korva:movimiento-actualizado', (e) => {
        if (userId && e?.userId === userId) { cargarPerfil(); cargarInscripcionesActivas(); }
      });
      return () => movimiento.remove();
    }, [userId])
  );

  useEffect(() => {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (url.includes('strava-connected')) {
        cargarPerfil();
        setModalStravaVisible(true);
      }
    });
    return () => subscription.remove();
  }, []);

  const cargarPerfil = async () => {
    try {
      const res = await consultarLecturaUsuario({ supabase, backendUrl: BACKEND_URL, userId, recurso: 'perfil', cacheBust: true, usarRutasSeguras: process.env.EXPO_PUBLIC_KORVA_SECURE_READS === '1' });
      const data = await res.json();
      if (data.error) {
        console.error('Error cargando perfil:', data.error, data.detalle);
        if (res.status === 404) {
          Alert.alert(t('profile.sessionStale'), data.detalle || t('profile.sessionStaleBody'));
        }
        return;
      }
      setUsuario(data.usuario);
      setStats(data.stats);
      setNivel(data.nivel);
      setInsignias(data.insignias || []);
      setInsigniasProgreso(data.insigniasProgreso || {});
      const { data: userData } = await supabase
        .from('users')
        .select('strava_habilitado')
        .eq('id', userId)
        .maybeSingle();
      setStravaHabilitado(!!userData?.strava_habilitado);
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const cargarActividades = async () => {
    try {
      const res = await consultarLecturaUsuario({ supabase, backendUrl: BACKEND_URL, userId, recurso: 'actividades', usarRutasSeguras: process.env.EXPO_PUBLIC_KORVA_SECURE_READS === '1' });
      const data = await res.json();
      setActividades(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error cargando actividades:', error);
    }
  };

  const eliminarActividad = async (actividadId) => {
    Alert.alert(t('profile.deleteActivityTitle'), t('profile.deleteActivityQuestion'), [
      { text: t('health.cancel'), style: 'cancel' },
      {
        text: t('profile.deleteActivityAction'), style: 'destructive',
        onPress: async () => {
          try {
            const resultado = await operacionUsuario({ supabase, backendUrl: BACKEND_URL, userId, accion: 'eliminar-actividad', actividadId, usarRutasSeguras: process.env.EXPO_PUBLIC_KORVA_SECURE_WRITES === '1' });
            const detalle = await resultado.json();
            if (!resultado.ok || detalle?.error) throw new Error(detalle?.error || 'No se pudo eliminar la actividad');
            setActividades(prev => prev.filter(a => a.id !== actividadId));
            await new Promise(resolve => setTimeout(resolve, 800));
            await cargarPerfil();
            await cargarActividades();
            await cargarInscripcionesActivas();
          } catch (error) {
            Alert.alert(t('profile.error'), t('profile.activityDeleteError'));
          }
        }
      }
    ]);
  };

  const cargarInscripcionesActivas = async () => {
    try {
      const { data, error } = await supabase
        .from('user_challenges')
        .select('id, numero_bib, version, modalidad, challenge_id, meta_fecha, km_completed, status, pausado, completed_at, challenges(title, modalidades, total_distance_km)')
        .eq('user_id', userId)
        .in('status', ['active', 'completed', 'shipped', 'cargado']);
      if (!error && data) {
        const terminales = new Set(['completed', 'shipped', 'cargado']);
        const fechaMs = (v) => {
          const ms = v ? new Date(v).getTime() : 0;
          return Number.isFinite(ms) ? ms : 0;
        };
        const ordenadas = [...data].sort((a, b) => {
          const aTerminal = terminales.has(a.status);
          const bTerminal = terminales.has(b.status);
          if (aTerminal !== bTerminal) return aTerminal ? 1 : -1;
          if (!aTerminal && !!a.pausado !== !!b.pausado) return a.pausado ? 1 : -1;
          if (aTerminal && bTerminal) return fechaMs(b.completed_at) - fechaMs(a.completed_at);
          return 0;
        });
        setInscripcionesActivas(ordenadas);
        const metas = {};
        data.forEach(d => { if (d.meta_fecha) metas[d.challenge_id] = d.meta_fecha; });
        setMetaFecha(metas);
      }
    } catch (error) {}
  };

  // Cambio de VERSIÓN (Estándar/Extendida). Los km no cambian: solo la distancia a completar.
  const cambiarModalidad = (inscripcion, nuevaVersion) => {
    if (nuevaVersion === versionDeInscripcion(inscripcion)) return;
    const nuevaData = { version: nuevaVersion, label: etiquetaVersion(nuevaVersion), distancia_km: distanciaDeVersion(inscripcion.challenges, nuevaVersion) };
    setModalCambioModalidad({ inscripcion, nuevaVersion, nuevaData });
  };

  const confirmarCambioModalidad = async () => {
    if (!modalCambioModalidad) return;
    const { inscripcion, nuevaVersion } = modalCambioModalidad;
    setModalCambioModalidad(null);
    setCambiandoModalidad(true);
    try {
      // `version` es lo que usa el backend; `modalidad` va por compatibilidad.
      const res = await fetch(`${BACKEND_URL}/usuarios/modalidad`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, challenge_id: inscripcion.challenge_id, version: nuevaVersion, modalidad: modalidadLegacy(nuevaVersion) })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setInscripcionesActivas(prev => prev.map(i =>
        i.challenge_id === inscripcion.challenge_id ? { ...i, version: nuevaVersion, modalidad: modalidadLegacy(nuevaVersion) } : i
      ));
      Alert.alert(t('profile.versionActivated').replace('{version}', t(nuevaVersion === 'extendida' ? 'profile.extendedVersion' : 'profile.standardVersion')), t('profile.versionActivatedBody'));
    } catch (error) {
      Alert.alert(t('profile.error'), t('profile.changeVersion'));
    } finally { setCambiandoModalidad(false); }
  };

  const aplicarMascaraFecha = (texto) => {
    // Solo números
    const numeros = texto.replace(/\D/g, '');
    if (numeros.length <= 2) return numeros;
    if (numeros.length <= 4) return `${numeros.slice(0,2)}/${numeros.slice(2)}`;
    return `${numeros.slice(0,2)}/${numeros.slice(2,4)}/${numeros.slice(4,8)}`;
  };

  const guardarMeta = async (inscripcion) => {
    const cId = inscripcion.challenge_id;
    const input = inputMeta[cId] || '';
    if (!input) {
      await supabase.from('user_challenges').update({ meta_fecha: null }).eq('user_id', userId).eq('challenge_id', cId);
      setMetaFecha(prev => { const n = { ...prev }; delete n[cId]; return n; });
      setEditandoMeta(prev => ({ ...prev, [cId]: false }));
      return;
    }
    const partes = input.split('/');
    if (partes.length !== 3) { Alert.alert(t('profile.goalFormat'), language === 'en' ? t('profile.goalDateFormatEn') : t('profile.goalDateFormat')); return; }
    const [primero, segundo, anio] = partes.map(Number);
    const dia = language === 'en' ? segundo : primero;
    const mes = language === 'en' ? primero : segundo;
    const fecha = new Date(anio, mes - 1, dia, 12, 0, 0);
    if (isNaN(fecha.getTime())) { Alert.alert(t('profile.invalidDate')); return; }
    if (fecha <= new Date()) { Alert.alert(t('profile.futureDate')); return; }
    setGuardandoMeta(prev => ({ ...prev, [cId]: true }));
    try {
      await supabase.from('user_challenges').update({ meta_fecha: fecha.toISOString() }).eq('user_id', userId).eq('challenge_id', cId);
      setMetaFecha(prev => ({ ...prev, [cId]: fecha.toISOString() }));
      setEditandoMeta(prev => ({ ...prev, [cId]: false }));
    } catch (error) {
      Alert.alert(t('profile.error'), t('profile.goalError'));
    } finally { setGuardandoMeta(prev => ({ ...prev, [cId]: false })); }
  };

  const abrirEdicion = () => {
    const d = usuario?.shipping_address;
    // FIX: referencia cargada correctamente al abrir edición
    setFormDireccion({
      nombre: d?.nombre || usuario?.name || '',
      direccion: d?.direccion || '',
      referencia: d?.referencia || '',
      ciudad: d?.ciudad || '',
      codigo_postal: d?.codigo_postal || '',
      provincia: d?.provincia || '',
      pais: d?.pais || '',
      telefono: d?.telefono || '',
      documento: d?.documento || '',
      indicaciones: d?.indicaciones || '',
    });
    setBusquedaDireccion(d?.direccion || '');
    setDireccionConfirmada(!!d?.direccion);
    setSugerenciasDireccion([]);
    setEditandoDireccion(true);
  };

  const buscarDirecciones = async (texto) => {
    setBusquedaDireccion(texto);
    // Sincronizar siempre — así funciona aunque no elijan de la lista
    setFormDireccion(prev => ({ ...prev, direccion: texto }));
    setDireccionConfirmada(false);
    if (texto.trim().length < 3) {
      setSugerenciasDireccion([]);
      return;
    }
    setBuscandoDireccion(true);
    try {
      const res = await fetch(`${BACKEND_URL}/direcciones/autocomplete?input=${encodeURIComponent(texto)}`);
      const data = await res.json();
      setSugerenciasDireccion(data.predicciones || []);
    } catch (error) {
      setSugerenciasDireccion([]);
    } finally {
      setBuscandoDireccion(false);
    }
  };

  const elegirDireccion = async (sugerencia) => {
    setBusquedaDireccion(sugerencia.descripcion);
    setSugerenciasDireccion([]);
    setBuscandoDireccion(true);
    try {
      const res = await fetch(`${BACKEND_URL}/direcciones/detalle/${sugerencia.place_id}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setFormDireccion(prev => ({
        ...prev,
        direccion: data.direccion || sugerencia.descripcion,
        ciudad: data.ciudad || prev.ciudad,
        codigo_postal: data.codigo_postal || prev.codigo_postal,
        pais: data.pais || prev.pais,
      }));
      setDireccionConfirmada(true);
    } catch (error) {
      Alert.alert(t('profile.error'), t('profile.addressLookupError'));
    } finally {
      setBuscandoDireccion(false);
    }
  };

  const guardarDireccion = async () => {
    const { nombre, direccion, ciudad, pais, telefono, codigo_postal } = formDireccion;
    if (!nombre?.trim() || !direccion?.trim() || !ciudad?.trim() || !pais?.trim()) {
      Alert.alert(t('profile.missingDataTitle'), t('profile.missingAddressData'));
      return;
    }
    // Solo advertencia si tiene una sola palabra — no bloquea
    const partesNombre = nombre.trim().split(' ').filter(Boolean);
    if (partesNombre.length < 2) {
      console.log('Nombre con una sola palabra:', nombre);
      // No bloqueamos — algunos nombres son de una sola palabra
    }
    // CP opcional — algunos países no usan
    // if (!codigo_postal || codigo_postal.trim().length < 3) { ... }
    // Teléfono recomendado pero no bloquea
    if (telefono && telefono.trim().length > 0 && telefono.trim().length < 6) {
      Alert.alert(t('profile.phoneInvalid'), t('profile.phoneInvalidBody'));
      return;
    }
    // CUIL recomendado pero no bloquea
    if ((pais.toLowerCase().includes('argentina') || pais.toLowerCase().includes('arg')) && formDireccion.documento) {
      const doc = formDireccion.documento?.trim().replace(/[^0-9]/g, '');
      if (doc.length > 0 && (doc.length < 7 || doc.length > 11)) {
        Alert.alert(t('profile.taxIdInvalid'), t('profile.taxIdInvalidBody'));
        return;
      }
    }
    setGuardando(true);
    try {
      // FIX: referencia guardada como campo separado, no concatenada en dirección
      const res = await operacionUsuario({ supabase, backendUrl: BACKEND_URL, userId, accion: 'guardar-direccion', shippingAddress: { ...formDireccion }, nombreCompleto: formDireccion.nombre, usarRutasSeguras: process.env.EXPO_PUBLIC_KORVA_SECURE_WRITES === '1' });
      const data = await res.json();
      if (data.error) throw new Error(data.detalle);
      setUsuario(prev => ({ ...prev, shipping_address: { ...formDireccion }, name: formDireccion.nombre }));
      setEditandoDireccion(false);
      Alert.alert(t('profile.addressSaved'), t('profile.addressSavedBody'));
    } catch (error) {
      Alert.alert(t('profile.error'), t('profile.addressSaveError'));
    } finally { setGuardando(false); }
  };

  const conectarStrava = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/strava-cupo?userId=${userId}`);
      const data = await res.json();
      if (data.disponible) {
        setModalStravaInfoVisible(true);
      } else if (data.motivo === 'sin_reto') {
        Alert.alert(
          t('profile.stravaAvailable'),
          t('profile.stravaNeedsChallenge')
        );
      } else {
        setModalStravaProximamente(true);
      }
    } catch (e) {
      setModalStravaProximamente(true);
    }
  };

  const conectarStravaConfirmado = () => {
    setModalStravaInfoVisible(false);
    conectarStravaReal();
  };


  const togglePausar = async (challengeId, pausado) => {
    try {
      const endpoint = pausado ? 'reanudar' : 'pausar';
      const res = await enviarAccionDesafio({ supabase, backendUrl: BACKEND_URL, userId, accion: endpoint, payload: { challenge_id: challengeId }, usarRutasSeguras: process.env.EXPO_PUBLIC_KORVA_SECURE_WRITES === '1' });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || 'No se pudo cambiar el estado');
      cargarInscripcionesActivas();
    } catch (e) {
      Alert.alert(t('profile.error'), t('profile.challengeStatusError'));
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

  const subirFoto = async () => {
    try {
      const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permiso.granted) {
        Alert.alert(t('profile.permissionRequired'), t('profile.galleryPermission'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });
      if (result.canceled) return;
      const base64 = result.assets[0].base64;
      const res = await fetch(`${BACKEND_URL}/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64,
          carpeta: 'avatars',
          nombre: `avatar_${userId}_${Date.now()}.jpg`,
        }),
      });
      const data = await res.json();
      if (data.url) {
        await supabase.from('users').update({ avatar_url: data.url }).eq('id', userId);
        setUsuario(prev => ({ ...prev, avatar_url: data.url }));
        Alert.alert(t('profile.photoUpdated'));
      }
    } catch (e) {
      Alert.alert(t('profile.error'), t('profile.photoUploadError'));
    }
  };

  const desconectarStrava = async () => {
    Alert.alert(
      t('profile.disconnectStravaTitle'),
      t('profile.disconnectStravaQuestion'),
      [
        { text: t('health.cancel'), style: 'cancel' },
        { text: t('health.disconnect'), style: 'destructive', onPress: async () => {
          try {
            const { error } = await supabase.from('users').update({
              strava_token: null,
              strava_refresh_token: null,
              strava_athlete_id: null,
              strava_token_expires_at: null,
              strava_habilitado: false,
            }).eq('id', userId);
            if (error) throw error;
            setUsuario(prev => ({ ...prev, strava_token: null, strava_habilitado: false }));
            Alert.alert(t('profile.stravaDisconnected'), t('profile.stravaDisconnectedBody'));
          } catch (e) {
            Alert.alert(t('profile.error'), t('profile.stravaDisconnectError'));
          }
        }},
      ]
    );
  };

  const conectarStravaReal = async () => {
    const result = await WebBrowser.openAuthSessionAsync(
      `${BACKEND_URL}/strava/auth?userId=${userId}`,
      'korva://strava-connected'
    );
    if (result.type === 'success' || result.url?.includes('strava-connected')) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      await cargarPerfil();
      await new Promise(resolve => setTimeout(resolve, 1500));
      await cargarPerfil();
      setModalStravaVisible(true);
    }
  };

  const cerrarSesion = async () => { await supabase.auth.signOut(); };

  const eliminarCuenta = () => {
    Alert.alert(
      t('profile.deleteAccountTitle'),
      t('profile.deleteAccountBody'),
      [
        { text: t('health.cancel'), style: 'cancel' },
        {
          text: t('profile.continue'),
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              t('profile.areYouSure'),
              t('profile.deleteAccountConfirmBody'),
              [
                { text: t('profile.keepAccount'), style: 'cancel' },
                {
                  text: t('profile.deleteForever'),
                  style: 'destructive',
                  onPress: confirmarEliminacion,
                },
              ]
            );
          },
        },
      ]
    );
  };

  const confirmarEliminacion = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { Alert.alert(t('profile.error'), t('profile.noSession')); return; }

      const res = await operacionUsuario({ supabase, backendUrl: BACKEND_URL, userId: session.user.id, accion: 'eliminar-cuenta', usarRutasSeguras: process.env.EXPO_PUBLIC_KORVA_SECURE_WRITES === '1' });
      const data = await res.json();

      if (data.error) {
        Alert.alert(t('profile.error'), t('profile.deleteAccountError'));
        return;
      }

      // Limpiar datos locales
      await supabase.auth.signOut();
      await AsyncStorage.clear();

      Alert.alert(t('profile.accountDeleted'), t('profile.accountDeletedBody'));
    } catch (e) {
      Alert.alert(t('profile.error'), t('profile.connectionError'));
    }
  };

  const formatearFechaCorta = (fecha) => {
    if (!fecha) return '';
    return new Date(fecha).toLocaleDateString(localeForLanguage(language), { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const toggleHistorial = () => {
    setMostrarTodasActividades(!mostrarTodasActividades);
    if (mostrarTodasActividades) {
      scrollRef.current?.scrollTo({ y: Math.max(0, actividadesY.current - 12), animated: true });
    }
  };

  const actividadesVisibles = mostrarTodasActividades ? actividades : actividades.slice(0, 1);
  const stravaConectado = !!usuario?.strava_token || !!usuario?.strava_habilitado || stravaHabilitado;
  const direccion = usuario?.shipping_address;
  const inicial = usuario?.name?.charAt(0)?.toUpperCase() || 'K';

  return (
    <SafeAreaView style={styles.scroll} edges={['top']}><ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={styles.container} onScroll={alDesplazarTour} scrollEventThrottle={64}>

      {/* Modal Próximamente Strava */}
      {/* Modal Strava Info */}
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
              {/* Aviso importante antes de conectar */}
              <View style={{ backgroundColor: colors.background, borderRadius: 12, padding: 14, marginBottom: 16, borderLeftWidth: 3, borderLeftColor: colors.brandOrange }}>
                <Text style={{ color: colors.brandOrange, fontWeight: 'bold', fontSize: 12, marginBottom: 8 }}>{t('profile.stravaWarningTitle')}</Text>
                <Text style={{ color: colors.textSoft, fontSize: 13, lineHeight: 20, marginBottom: 6 }}>{t('profile.stravaWarning1')}</Text>
                <Text style={{ color: colors.textSoft, fontSize: 13, lineHeight: 20, marginBottom: 6 }}>{t('profile.stravaWarning2')}</Text>
                <Text style={{ color: colors.textSoft, fontSize: 13, lineHeight: 20 }}>{t('profile.stravaWarning3')}</Text>
              </View>

              <TouchableOpacity style={styles.modalBtn} onPress={conectarStravaConfirmado}>
                <Text style={styles.modalBtnText}>{t('strava.connect')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={{ alignItems: 'center', paddingVertical: 12 }} onPress={() => setModalStravaInfoVisible(false)}>
                <Text style={{ color: colors.textMuted, fontSize: 14 }}>{t('strava.close')}</Text>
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

      {/* Modal instructivo Strava */}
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

      {/* Modal cambio de modalidad */}
      <Modal visible={!!modalCambioModalidad} transparent animationType="fade" onRequestClose={() => setModalCambioModalidad(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEmoji}>🎯</Text>
            <Text style={styles.modalTitulo}>
              {t('profile.versionLabel')} {t(modalCambioModalidad?.nuevaVersion === 'extendida' ? 'profile.extendedVersion' : 'profile.standardVersion')} · {modalCambioModalidad?.nuevaData?.distancia_km} km
            </Text>
            <Text style={styles.modalSubtitulo}>{modalCambioModalidad?.inscripcion?.challenges?.title}</Text>
            <View style={styles.confirmInfoBox}>
              <Text style={styles.confirmInfoTexto}>
                {t('profile.newGoalText').replace('{distance}', String(modalCambioModalidad?.nuevaData?.distancia_km))}
              </Text>
              <Text style={styles.confirmInfoTexto}>
                {t('profile.walkRunCycle')}
              </Text>
              {(() => {
                const estandarKm = distanciaDeVersion(modalCambioModalidad?.inscripcion?.challenges, 'estandar');
                if (modalCambioModalidad?.nuevaVersion !== 'estandar' && estandarKm && estandarKm !== modalCambioModalidad?.nuevaData?.distancia_km) {
                  return (
                    <Text style={styles.confirmInfoTexto}>
                      {t('profile.medalInscription').replace('{distance}', String(estandarKm))}
                    </Text>
                  );
                }
                return null;
              })()}
            </View>
            <TouchableOpacity style={styles.modalBtn} onPress={confirmarCambioModalidad}>
              <Text style={styles.modalBtnText}>{t('profile.changeConfirm')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={{ alignItems: 'center', paddingVertical: 12 }} onPress={() => setModalCambioModalidad(null)}>
              <Text style={{ color: colors.textMuted, fontSize: 14 }}>{t('profile.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Perfil */}
      <View style={styles.heroBg}>
        <View style={{ alignItems: 'flex-end', marginBottom: 8 }}>
          <LanguageSelector />
        </View>
        <View style={styles.heroRow}>
        <TouchableOpacity style={styles.avatarWrapper} onPress={subirFoto} accessibilityRole="button" accessibilityLabel={t('profile.changePhoto')}>
          {usuario?.avatar_url ? (
            <Image source={{ uri: usuario.avatar_url }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarLetra}>{inicial}</Text>
            </View>
          )}
          <View style={styles.avatarCamara}>
            <Ionicons name="camera-outline" size={14} color={colors.text} />
          </View>
        </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroEyebrow}>{t('profile.eyebrow')}</Text>
            <Text style={styles.nombre}>{usuario?.name || t('profile.loading')}</Text>
            <Text style={styles.heroSub}>{t('profile.tagline')}</Text>
            <TouchableOpacity style={styles.editarPerfil} accessibilityRole="button"
              onPress={() => { setNombreEditado(usuario?.name || ''); setEditandoNombre(true); }}>
              <Ionicons name="create-outline" size={15} color={colors.actionBlue} />
              <Text style={styles.editarPerfilText}>{t('profile.edit')}</Text>
            </TouchableOpacity>
          </View>
        </View>
        {editandoNombre && (
          <View style={{ marginTop: 20, alignItems: 'stretch' }}>
            <Text style={styles.email}>{usuario?.email}</Text>
            <TextInput
              style={{ color: colors.text, fontSize: 18, fontWeight: 'bold', borderBottomWidth: 1, borderColor: colors.brandOrange, textAlign: 'left', paddingVertical: 4 }}
              value={nombreEditado}
              onChangeText={setNombreEditado}
              autoFocus
              placeholder={t('profile.namePlaceholder')}
              placeholderTextColor="#4a6a8a"
            />
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <TouchableOpacity
                style={{ backgroundColor: colors.brandOrange, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8, marginRight: 8 }}
                onPress={async () => {
                  const nombre = nombreEditado.trim();
                  if (!nombre || nombre.length < 2) {
                    Alert.alert(t('profile.nameInvalid'), t('profile.enterFullName'));
                    return;
                  }
                  await fetch(`${BACKEND_URL}/usuarios/nombre`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ user_id: userId, nombre }),
                  });
                  setUsuario(prev => ({ ...prev, name: nombre }));
                  setEditandoNombre(false);
                }}
              >
                <Text style={{ color: colors.text, fontWeight: 'bold', fontSize: 13 }}>{t('profile.save')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1, borderColor: '#2a3a4a' }}
                onPress={() => setEditandoNombre(false)}
              >
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('profile.cancel')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* Banner dirección faltante */}
      {!usuario?.shipping_address && inscripcionesActivas.length > 0 && (
        <TouchableOpacity
          style={{ backgroundColor: '#7C3AED22', borderRadius: 12, padding: 14, marginBottom: 16, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#7C3AED' }}
          onPress={() => scrollRef.current?.scrollTo({ y: direccionY.current, animated: true })}
        >
          <Text style={{ fontSize: 20, marginRight: 10 }}>📦</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: 'bold', fontSize: 14 }}>{t('profile.shippingAddressMissing')}</Text>
            <Text style={{ color: colors.textSoft, fontSize: 12 }}>{t('profile.shippingAddressNeeded')}</Text>
          </View>
          <Text style={{ color: '#7C3AED', fontSize: 16 }}>→</Text>
        </TouchableOpacity>
      )}

      {/* Stats — solo los 3 más importantes */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}><Ionicons name="navigate-outline" size={16} color={colors.brandOrangeSoft} style={{ marginBottom: 6 }} /><Text style={styles.statNumero}>{stats?.total_km || 0}</Text><Text style={styles.statLabel}>{t('profile.totalKm')}</Text></View>
        <View style={styles.statCard}><Ionicons name="medal-outline" size={16} color={colors.brandOrangeSoft} style={{ marginBottom: 6 }} /><Text style={styles.statNumero}>{stats?.medallas || 0}</Text><Text style={styles.statLabel}>{t('profile.medals')}</Text></View>
        <View style={styles.statCard}><Ionicons name="flame-outline" size={16} color={colors.brandOrangeSoft} style={{ marginBottom: 6 }} /><Text style={styles.statNumero}>{stats?.racha_actual || 0}</Text><Text style={styles.statLabel}>{t('profile.streak')}</Text></View>
      </View>

      <TouchableOpacity
        style={styles.korvaMundiPerfil}
        onPress={() => navigation.navigate('KorvaMundi')}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel={t('profile.openWorld')}
      >
        <View style={styles.korvaMundiPerfilIcon}>
          <Ionicons name="globe-outline" size={18} color={colors.textSoft} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.korvaMundiPerfilTitle}>KorvaMundi</Text>
          <Text style={styles.korvaMundiPerfilMeta}>
            {(() => {
              const terminales = new Set(['completed', 'shipped', 'cargado']);
              const conquistas = inscripcionesActivas.filter((i) => terminales.has(i.status)).length;
              const enCurso = inscripcionesActivas.filter((i) => i.status === 'active' && !i.pausado).length;
              if (conquistas === 0 && enCurso === 0) return t('profile.worldWaiting');
              if (conquistas === 0) return `${enCurso} ${t('profile.adventuresInProgress')}`;
              if (enCurso === 0) return `${conquistas} ${t('profile.conquests')} · KorvaMundi`;
              return `${conquistas} ${t('profile.conquests')} · ${enCurso} ${t('profile.adventuresInProgress')}`;
            })()}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
      </TouchableOpacity>


      {/* Retos activos */}
      {(inscripcionesActivas.length > 0 || tieneRutaLibre) && (
        <View style={{ width: '100%', marginBottom: 20 }}>
          <Text style={[styles.seccionTitulo, { paddingHorizontal: 24 }]}>{t('profile.challenges')}</Text>
          <ScrollView
            horizontal
            style={alturasRetos[retoIndex] ? { height: alturasRetos[retoIndex] } : undefined}
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={e => setRetoIndex(Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH))}
          >
            {aventurasPerfil.map((inscripcion, idx) => {
              if (inscripcion.libre) return (
                <View key="islandia-libre" style={{ width: SCREEN_WIDTH, paddingHorizontal: 24, alignSelf: 'flex-start' }}
                  onLayout={e => { const h = Math.ceil(e.nativeEvent.layout.height); setAlturasRetos(prev => prev[idx] === h ? prev : { ...prev, [idx]: h }); }}>
                  {(() => {
                    // Islandia con la misma tarjeta que los demás desafíos; verde = ruta libre.
                    const pl = rutaLibre?.datos?.participacion;
                    if (!pl) return <RutaLibreCardVista navigation={navigation} estado={rutaLibre} destacado accion="route" onActualizar={() => actualizarRutaLibre({ conservarDatos: true })} />;
                    const pctL = Math.min(100, Number(pl.porcentaje) || 0);
                    return (
                      <View style={[styles.retoCard, { borderColor: '#32665C' }]}>
                        <Text style={[styles.retoEyebrow, { color: '#78DEC5' }]}>{pl.estado === 'pausada' ? t('profile.freePaused') : pl.estado === 'completada' ? t('profile.freeCompleted') : t('profile.freeNoMedal')}</Text>
                        <View style={styles.retoTitleRow}>
                          <Text style={styles.retoCardTitulo}>Islandia · Ring Road</Text>
                          <View style={styles.retoPctPill}><Text style={[styles.retoProgressPct, { color: '#78DEC5' }]}>{Math.floor(pctL)}%</Text></View>
                        </View>
                        <View style={styles.retoMetricRow}>
                          <Text style={styles.retoMetric}>{formatoKm(pl.km)}</Text>
                          <Text style={styles.retoMetricUnit}>km</Text>
                        </View>
                        <Text style={styles.retoKm}>{language === 'en' ? 'of 1,400 km' : 'de 1.400 km'}</Text>
                        <View style={styles.retoProgressBar}><View style={[styles.retoProgressFill, { width: `${pctL}%`, backgroundColor: '#78DEC5' }]} /></View>
                        <TouchableOpacity style={styles.retoRutaBtn} accessibilityRole="button" onPress={() => navigation.navigate('RutaLibre', { abrirRuta: true })}>
                          <Ionicons name="map-outline" size={16} color={colors.actionBlue} />
                          <Text style={styles.retoRutaBtnText}>{t('profile.viewRoute')}</Text>
                          <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.retoRutaBtn} accessibilityRole="button"
                          onPress={() => setProgresoCompartir({ titulo: 'Islandia · Ring Road', km: pl.km, total: 1400, challenge_id: '3b211caf-ee16-54c8-a93c-343a5eb2d57e' })}>
                          <Ionicons name="share-outline" size={16} color={colors.actionBlue} /><Text style={styles.retoRutaBtnText}>{t('profile.shareProgress')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.retoRutaBtn} accessibilityRole="button" onPress={() => navigation.navigate('RutaLibre')}>
                          <Ionicons name="book-outline" size={16} color={colors.actionBlue} />
                          <Text style={styles.retoRutaBtnText}>{t('profile.challengeStory')}</Text>
                          <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                        </TouchableOpacity>
                      </View>
                    );
                  })()}
                </View>
              );
              const cId = inscripcion.challenge_id;
              const versionActual = versionDeInscripcion(inscripcion);
              const versiones = versionesDelDesafio(inscripcion.challenges).filter(v => v.distancia_km !== null);
              const distanciaTotal = distanciaDeInscripcion(inscripcion, inscripcion.challenges) || 0;
              const puedeCambiarVersion = inscripcion.status === 'active'; // terminados: congelados
              const kmCompletados = inscripcion.km_completed || 0;
              const pct = distanciaTotal > 0 ? Math.min((kmCompletados / distanciaTotal) * 100, 100) : 0;
              const mFecha = metaFecha[cId];
              const detallesAbiertos = !!detallesReto[cId];
              // El plan escala solo por la distancia de la versión (no asume deporte).

              return (
                <View key={cId} style={{ width: SCREEN_WIDTH, paddingHorizontal: 24, alignSelf: 'flex-start' }}
                  onLayout={e => { const h = Math.ceil(e.nativeEvent.layout.height); setAlturasRetos(prev => prev[idx] === h ? prev : { ...prev, [idx]: h }); }}>
                  <View style={styles.retoCard}>
                    <Text style={styles.retoEyebrow}>{inscripcion.status === 'active' ? (inscripcion.pausado ? t('profile.challengePaused') : t('home.yourAdventure')) : t('profile.challengeCompleted')}</Text>
                    <View style={styles.retoTitleRow}>
                      <Text style={styles.retoCardTitulo}>{inscripcion.challenges?.title}</Text>
                      <View style={styles.retoPctPill}><Text style={styles.retoProgressPct}>{pct.toFixed(0)}%</Text></View>
                    </View>
                    <View style={styles.retoMetricRow}>
                      <Text style={styles.retoMetric}>{formatoKm(kmCompletados)}</Text>
                      <Text style={styles.retoMetricUnit}>km</Text>
                    </View>
                    <Text style={styles.retoKm}>{language === 'en' ? 'of' : 'de'} {distanciaTotal} km</Text>
                    <View style={styles.retoProgressBar}>
                      <View style={[styles.retoProgressFill, { width: `${pct}%` }]} />
                    </View>
                    <View style={styles.retoResumen}>
                      <Text style={styles.retoVersionResumen}>{t('profile.yourPace')}</Text>
                      {mFecha && (
                        <View style={styles.retoMetaResumen}>
                          <Ionicons name="calendar-outline" size={13} color={colors.textMuted} />
                          <Text style={styles.retoMetaResumenText}>{language === 'en' ? 'Goal:' : 'Meta:'} {new Date(mFecha).toLocaleDateString(localeForLanguage(language), { day: 'numeric', month: 'short' })}</Text>
                        </View>
                      )}
                    </View>
                    <TouchableOpacity
                      style={styles.retoRutaBtn}
                      onPress={() => navigation.navigate('DetalleReto', {
                        item: {
                          ...inscripcion,
                          challenge: inscripcion.challenges?.title,
                          km_completados: kmCompletados,
                          distancia_total: distanciaTotal,
                          porcentaje: pct,
                        },
                        userId,
                        nombrePersona: usuario?.nombre || usuario?.name || '',
                        abrirRuta: true,
                      })}
                      accessibilityRole="button"
                    >
                      <Ionicons name="map-outline" size={16} color={colors.actionBlue} />
                      <Text style={styles.retoRutaBtnText}>{t('profile.viewRoute')}</Text>
                      <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.retoRutaBtn} accessibilityRole="button"
                      onPress={() => setProgresoCompartir({ titulo: inscripcion.challenges?.title, km: kmCompletados, total: distanciaTotal, challenge_id: inscripcion.challenge_id })}>
                      <Ionicons name="share-outline" size={16} color={colors.actionBlue} /><Text style={styles.retoRutaBtnText}>{t('profile.shareProgress')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.retoDetailsToggle}
                      onPress={() => setDetallesReto(prev => ({ ...prev, [cId]: !prev[cId] }))}
                      accessibilityRole="button" accessibilityState={{ expanded: detallesAbiertos }}>
                      <Text style={styles.retoDetailsLabel}>{t('profile.optionsDocuments')}</Text>
                      <Ionicons name={detallesAbiertos ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                    {detallesAbiertos && (
                      <View style={styles.retoSettings}>
                    <Text style={styles.modalidadLabel}>{t('profile.challengeDistance')}</Text>
                    <View style={styles.modalidadBtns}>
                      {versiones.map((v) => (
                        <TouchableOpacity
                          key={v.version}
                          style={[styles.modalidadBtn, versionActual === v.version && styles.modalidadBtnActivo]}
                          onPress={() => cambiarModalidad(inscripcion, v.version)}
                          disabled={cambiandoModalidad || !puedeCambiarVersion}
                        >
                          <Text style={[styles.modalidadBtnText, versionActual === v.version && styles.modalidadBtnTextActivo]}>
                            {v.label} · {v.distancia_km} km
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <View style={styles.metaSeparador} />
                    <View style={styles.metaHeader}>
                      <Text style={styles.metaTitulo}>{t('profile.personalGoal')}</Text>
                      <TouchableOpacity onPress={() => {
                        setInputMeta(prev => ({ ...prev, [cId]: mFecha ? new Date(mFecha).toLocaleDateString(localeForLanguage(language)) : '' }));
                        setEditandoMeta(prev => ({ ...prev, [cId]: !prev[cId] }));
                      }}>
                      <Text style={styles.metaEditarBtn}>{editandoMeta[cId] ? t('profile.cancel') : mFecha ? t('profile.edit') : `+ ${t('profile.chooseDate')}`}</Text>
                      </TouchableOpacity>
                    </View>
                    {editandoMeta[cId] ? (
                      <>
                        <View style={styles.metaInputRow}>
                          <TextInput
                            style={styles.metaInput}
                            value={inputMeta[cId] || ''}
                            onChangeText={v => setInputMeta(prev => ({ ...prev, [cId]: aplicarMascaraFecha(v) }))}
                            placeholder={language === 'en' ? 'MM/DD/YYYY' : 'DD/MM/AAAA'}
                            placeholderTextColor="#4a6a8a"
                            keyboardType="numeric"
                            maxLength={10}
                          />
                          <TouchableOpacity style={styles.metaGuardarBtn} onPress={() => guardarMeta(inscripcion)} disabled={guardandoMeta[cId]}>
                            {guardandoMeta[cId] ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.metaGuardarBtnText}>{t('profile.saveGoal')}</Text>}
                          </TouchableOpacity>
                        </View>
                        <Text style={styles.metaVacio}>{t('profile.goalReference')}</Text>
                      </>
                    ) : mFecha ? (
                      <View style={styles.metaInfo}>
                        <Text style={styles.metaFechaText}>{t('profile.goalPrefix')} {formatearFecha(mFecha, language)}</Text>
                        <Text style={styles.metaDias}>{diasEntre(new Date(), new Date(mFecha))} {t('profile.daysRemaining')}</Text>
                        <Text style={styles.metaRitmo}>
                          {t('profile.goalPaceLabel').replace('{pace}', (Math.max(0, distanciaTotal - kmCompletados) / diasEntre(new Date(), new Date(mFecha))).toFixed(1))}
                        </Text>
                        <Text style={styles.metaVacio}>{t('profile.goalNotTrainingPlan')}</Text>
                      </View>
                    ) : (
                      <Text style={styles.metaVacio}>{t('profile.goalOptional')}</Text>
                    )}
                      </View>
                    )}
                    <View style={styles.retoActions}>
                      <TouchableOpacity
                        style={styles.challengeAction}
                        onPress={() => navigation.navigate('DetalleReto', {
                          item: {
                            ...inscripcion,
                            challenge: inscripcion.challenges?.title || inscripcion.challenges?.name || 'Desafío',
                            km_completados: kmCompletados,
                            distancia_total: distanciaTotal,
                            porcentaje: pct,
                            meta_fecha: mFecha || inscripcion.meta_fecha || '',
                          },
                          userId,
                          nombrePersona: usuario?.name,
                        })}
                      >
                        <Text style={{ color: colors.textSoft, fontWeight: 'bold', fontSize: 12 }}><Ionicons name="book-outline" size={14} color={colors.textSoft} /> {t('profile.story')}</Text>
                      </TouchableOpacity>
                      {inscripcion.status === 'active' && (
                        <TouchableOpacity
                          style={styles.challengeAction}
                          onPress={() => togglePausar(inscripcion.challenge_id, inscripcion.pausado)}
                        >
                          <View style={styles.retoActionRow}>
                            <Ionicons name={inscripcion.pausado ? 'play-outline' : 'pause-outline'} size={14} color={inscripcion.pausado ? colors.brandOrangeSoft : colors.textMuted} />
                            <Text style={styles.secondaryActionText}>{inscripcion.pausado ? t('register.resume') : t('register.pause')}</Text>
                          </View>
                        </TouchableOpacity>
                      )}
                      {['completed', 'cargado', 'shipped'].includes(inscripcion.status) && (
                        <TouchableOpacity
                          style={styles.challengeAction}
                          onPress={() => setModalEnvioReto(inscripcion)}
                        >
                          <Text style={{ color: colors.textSoft, fontWeight: 'bold', fontSize: 12 }}><Ionicons name="medal-outline" size={14} color={colors.brandOrangeSoft} /> {t('profile.medalShipping')}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    {detallesAbiertos && <View style={styles.bibRow}>
                      <TouchableOpacity style={styles.bibBtn} onPress={() => descargarBib('dorsal', inscripcion.challenge_id)} disabled={!!cargandoBib}>
                        {cargandoBib === 'dorsal' ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.bibBtnText}><Ionicons name="document-text-outline" size={14} color={colors.textSoft} /> {t('profile.bib')}</Text>}
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.bibBtn, styles.bibBtnSecundario]} onPress={() => descargarBib('postal', inscripcion.challenge_id)} disabled={!!cargandoBib}>
                        {cargandoBib === 'postal' ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={[styles.bibBtnText, { color: colors.textSoft }]}><Ionicons name="image-outline" size={14} color={colors.textSoft} /> {t('profile.postcard')}</Text>}
                      </TouchableOpacity>
                    </View>}
                    {['completed', 'cargado', 'shipped'].includes(inscripcion.status) && (
                      <TouchableOpacity style={styles.completedShareBtn} accessibilityRole="button"
                        onPress={() => setRetoCompartir({ ...inscripcion, distancia_total: distanciaTotal })}>
                        <Ionicons name="share-outline" size={16} color={colors.brandOrangeSoft} />
                        <Text style={styles.completedShareText}>{t('profile.shareCompleted')}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })}
          </ScrollView>
          {aventurasPerfil.length > 1 && (
            <View style={styles.dotsRow}>
              {Array.from({ length: aventurasPerfil.length }, (_, i) => (
                <View key={i} style={[styles.dot, i === retoIndex && styles.dotActivo]} />
              ))}
            </View>
          )}
        </View>
      )}

      <Modal visible={!!modalEnvioReto} transparent animationType="fade" onRequestClose={() => setModalEnvioReto(null)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setModalEnvioReto(null)}>
          <View style={[styles.modalCard, { padding: 24 }]}>
            <Text style={{ fontSize: 30, marginBottom: 10, textAlign: 'center' }}>🎁</Text>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: 'bold', textAlign: 'center', marginBottom: 6 }}>{t('profile.aboutMedal')}</Text>
            <Text style={{ color: '#6F91B5', fontSize: 12, textAlign: 'center', marginBottom: 16 }}>{modalEnvioReto?.challenge || modalEnvioReto?.challenge_title || ''}</Text>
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
              <Text style={{ color: colors.actionBlue, fontWeight: 'bold', fontSize: 13 }}>{t('profile.shippingInfo')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setModalEnvioReto(null)}>
              <Text style={{ color: '#6F8298', textAlign: 'center', fontSize: 13 }}>{t('profile.close')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Actividades */}
      <View style={styles.seccion} ref={refTourActividades} collapsable={false} onLayout={(e) => { actividadesY.current = e.nativeEvent.layout.y; }}>
        <View style={styles.activitiesHeading}>
          <Text style={[styles.seccionTitulo, { marginBottom: 0, flex: 1 }]}>{t('profile.activities')}</Text>
          <TouchableOpacity style={styles.activitiesLink} onPress={() => navigation.navigate('MisActividades')}
            accessibilityRole="button" accessibilityLabel={t('profile.viewAll')}>
            <Text style={styles.activitiesLinkText}>{t('profile.viewAll')}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.actionBlue} />
          </TouchableOpacity>
        </View>
        {mostrarTodasActividades && (
          <TouchableOpacity style={styles.collapseTop} onPress={toggleHistorial}>
            <Ionicons name="chevron-up" size={16} color={colors.textSoft} />
            <Text style={styles.verTodasText}>{t('profile.hideHistory')}</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.activitiesHint}>{t('profile.activityHint')}</Text>
        {actividades.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyEmoji}>🏁</Text>
            <Text style={styles.emptyText}>{t('profile.noActivities')}</Text>
            <Text style={styles.emptySubtext}>{t('profile.logFromRegister')}</Text>
          </View>
        ) : (
          <>
            {actividadesVisibles.map((act, i) => (
              <TouchableOpacity
                key={i}
                style={styles.actividadRow}
                activeOpacity={0.82}
                onPress={() => navigation.navigate('DetalleActividad', { actividad: act, userId })}
              >
                <View style={styles.actividadIcon}><Ionicons name={iconoDeporteActividad(act.sport_type)} size={22} color={colors.brandOrangeSoft} /></View>
                <View style={styles.actividadInfo}>
                  <Text style={styles.actividadFecha}>{formatearFechaCorta(act.recorded_at)}</Text>
                  <Text style={styles.actividadTipo}>
                    {nombreDeporteActividad(act.sport_type)}
                    {' · ' + nombreFuenteActividad(act.source)}
                  </Text>
                </View>
                <Text style={styles.actividadKm}>{formatoKm(act.distance_km)} km</Text>
                <TouchableOpacity onPress={() => navigation.navigate('DetalleActividad', { actividad: act, userId, abrirCompartir: true })}
                  style={styles.eliminarBtn} accessibilityRole="button" accessibilityLabel={t('profile.avatarShare')}>
                  <Ionicons name="share-outline" size={18} color={colors.brandOrangeSoft} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => eliminarActividad(act.id)} style={styles.eliminarBtn}
                  accessibilityRole="button" accessibilityLabel={t('profile.deleteActivity')}>
                  <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                </TouchableOpacity>
              </TouchableOpacity>
            ))}
            {actividades.length > 1 && (
              <TouchableOpacity style={styles.verTodasBtn} onPress={toggleHistorial}>
                <Text style={styles.verTodasText}>
                  {mostrarTodasActividades ? `▲ ${t('profile.hideHistory')}` : `▼ ${t('profile.fullHistory')} (${actividades.length - 1})`}
                </Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {/* Nivel */}
      {nivel && (
        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}><Ionicons name="flash-outline" size={18} color={colors.brandOrange} /> {t('profile.level')}</Text>
          <View style={styles.nivelCard}>
            <Text style={styles.nivelEmoji}>{nivel.emoji}</Text>
            <View style={styles.nivelInfo}>
              <Text style={styles.nivelNombre}>{language === 'en' ? (nivelesEn[nivel.nombre] || nivel.nombre) : nivel.nombre}</Text>
              {nivel.siguiente 
                ? <Text style={styles.nivelSiguiente}>{t(nivel.faltanParaSiguiente === 1 ? 'profile.levelNextOne' : 'profile.levelNextMany').replace('{count}', String(nivel.faltanParaSiguiente))}</Text>
                : <Text style={styles.nivelSiguiente}>{t('profile.maxLevel')}</Text>
              }
            </View>
          </View>
        </View>
      )}

      {/* Logros */}
      {(insignias.length > 0 || Object.keys(insigniasProgreso).length > 0) && (
        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}><Ionicons name="trophy-outline" size={18} color={colors.brandOrange} /> {t('profile.achievements')} {insignias.length > 0 ? `(${insignias.length})` : ''}</Text>
          
          {/* Carrusel horizontal de logros ganados */}
          {insignias.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {insignias.map((ins, i) => (
                <View key={i} style={[styles.logroCard, { marginRight: 8 }]}>
                  <Text style={styles.logroEmoji}>{ins.emoji}</Text>
                  <Text style={styles.logroNombre}>{language === 'en' ? (logrosEn[ins.id] || logrosNombreEn[ins.nombre] || ins.nombre) : ins.nombre}</Text>
                </View>
              ))}
            </ScrollView>
          )}

          {/* Solo el próximo logro más cercano */}
          {(() => {
            const categorias = ['distancia','racha','actividades','challenges','consistencia','especial'];
            const proximos = categorias.map(k => insigniasProgreso?.[k]).filter(Boolean);
            if (proximos.length === 0) return null;
            const proximo = proximos[0];
            const categoria = categorias.find(k => insigniasProgreso?.[k] === proximo);
            const unidadesEn = { km: 'km', 'días seguidos': 'days in a row', actividades: 'activities', challenges: 'challenges', semanas: 'weeks' };
            const restante = language === 'en' ? Number(proximo.falta).toLocaleString('en-US', { maximumFractionDigits: 1 }) : proximo.falta;
            const textoRestante = t('profile.achievementRemaining').replace('{count}', String(restante)).replace('{unit}', language === 'en' ? (unidadesEn[proximo.unidad] || proximo.unidad) : proximo.unidad);
            return (
              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: 10, padding: 10 }}>
                <Text style={{ fontSize: 18, marginRight: 8 }}>🎯</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.textSoft, fontSize: 12, fontWeight: 'bold' }}>{language === 'en' ? (logrosNombreEn[proximo.nombre] || logrosEn[`${categoria}_${proximo.id}`] || proximo.nombre) : proximo.nombre}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>{textoRestante}</Text>
                </View>
                <Text style={{ color: colors.brandOrange }}>🔒</Text>
              </View>
            );
          })()}
        </View>
      )}

      <View style={styles.seccion}>
        <KorvaGroups navigation={navigation} />
      </View>

      {/* Dirección */}
      <View style={styles.seccion} ref={refTourDireccion} collapsable={false} onLayout={e => { direccionY.current = e.nativeEvent.layout.y; }}>
        <Text style={{ color: colors.textMuted, fontSize: 11, textAlign: 'center', marginBottom: 12 }}>
          {t('profile.shippingPrivacy')}
        </Text>
        <Text style={styles.seccionTitulo}><Ionicons name="cube-outline" size={18} color={colors.textSoft} /> {t('profile.shippingAddress')}</Text>
        {editandoDireccion ? (
          <View style={styles.formCard}>
            <Text style={styles.formLabel}>{t('profile.fullNameShipping')}</Text>
            <TextInput style={styles.input} value={formDireccion.nombre} onChangeText={v => setFormDireccion(p => ({ ...p, nombre: v }))} placeholder={language === 'en' ? 'Jane Smith' : 'Juan Pérez'} placeholderTextColor="#4a6a8a" />

            <Text style={styles.formLabel}>{t('profile.address')} <Text style={styles.opcionalTexto}>{t('profile.searchAddressHint')}</Text></Text>
            <TextInput
              style={styles.input}
              value={busquedaDireccion}
              onChangeText={buscarDirecciones}
              placeholder={t('profile.addressPlaceholder')}
              placeholderTextColor="#4a6a8a"
            />
            {buscandoDireccion && <ActivityIndicator color="#1E6FD9" size="small" style={{ marginBottom: 12 }} />}
            {sugerenciasDireccion.length > 0 && (
              <View style={styles.sugerenciasBox}>
                {sugerenciasDireccion.map((s, i) => (
                  <TouchableOpacity key={i} style={styles.sugerenciaItem} onPress={() => elegirDireccion(s)}>
                    <Text style={styles.sugerenciaTexto}>{s.descripcion}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {direccionConfirmada && (
              <View style={styles.direccionConfirmadaBox}>
                <Text style={styles.direccionConfirmadaTexto}>{t('profile.addressVerified')}</Text>
              </View>
            )}

            {/* FIX: campo referencia guardado correctamente como campo separado */}
            <Text style={styles.formLabel}>{t('profile.addressReference')} <Text style={styles.opcionalTexto}>{t('profile.optional')}</Text></Text>
            <TextInput
              style={styles.input}
              value={formDireccion.referencia || ''}
              onChangeText={v => setFormDireccion(p => ({ ...p, referencia: v }))}
              placeholder={language === 'en' ? 'E.g. Building B, Apt 302 / Floor 4, Unit A' : 'Ej: Torre B, Apto 302 / Piso 4 Depto A'}
              placeholderTextColor="#4a6a8a"
            />

            <Text style={styles.formLabel}>{t('profile.city')}</Text>
            <TextInput style={styles.input} value={formDireccion.ciudad} onChangeText={v => setFormDireccion(p => ({ ...p, ciudad: v }))} placeholder={language === 'en' ? 'Melbourne' : 'Buenos Aires'} placeholderTextColor="#4a6a8a" />
            <Text style={styles.formLabel}>{t('profile.state')}</Text>
            <TextInput style={styles.input} value={formDireccion.provincia || ''} onChangeText={v => setFormDireccion(p => ({ ...p, provincia: v }))} placeholder={language === 'en' ? 'E.g. California, Ontario, Victoria' : 'Ej: Buenos Aires, Cataluña, California'} placeholderTextColor="#4a6a8a" />
            <Text style={styles.formLabel}>{t('profile.postalCode')}</Text>
            <TextInput style={styles.input} value={formDireccion.codigo_postal} onChangeText={v => setFormDireccion(p => ({ ...p, codigo_postal: v }))} placeholder="1425" placeholderTextColor="#4a6a8a" keyboardType="numeric" />
            <Text style={styles.formLabel}>{t('profile.country')}</Text>
            <TextInput style={styles.input} value={formDireccion.pais} onChangeText={v => setFormDireccion(p => ({ ...p, pais: v }))} placeholder={language === 'en' ? 'Australia' : 'Argentina'} placeholderTextColor="#4a6a8a" />
            <Text style={styles.formLabel}>{t('profile.phone')}</Text>
            <TextInput style={styles.input} value={formDireccion.telefono} onChangeText={v => setFormDireccion(p => ({ ...p, telefono: v }))} placeholder="+54 11 1234 5678" placeholderTextColor="#4a6a8a" keyboardType="phone-pad" />
            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: -8, marginBottom: 8 }}>{t('profile.phoneHint')}</Text>

            {(formDireccion.pais?.toLowerCase().includes('argentina') || formDireccion.pais?.toLowerCase().includes('arg')) && (
              <>
                <Text style={styles.formLabel}>{t('profile.cuil')} <Text style={{ color: colors.textMuted, fontWeight: 'normal' }}>{t('profile.requiredArgentina')}</Text></Text>
                <TextInput
                  style={styles.input}
                  value={formDireccion.documento}
                  onChangeText={v => setFormDireccion(p => ({ ...p, documento: v.replace(/[^0-9]/g, '') }))}
                  placeholder={t('profile.cuilPlaceholder')}
                  placeholderTextColor="#4a6a8a"
                  keyboardType="numeric"
                  maxLength={11}
                />
              </>
            )}

            <Text style={styles.formLabel}>{t('profile.deliveryNotes')} <Text style={{ color: colors.textMuted, fontWeight: 'normal' }}>{t('profile.optional')}</Text></Text>
            <TextInput
              style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
              value={formDireccion.indicaciones}
              onChangeText={v => setFormDireccion(p => ({ ...p, indicaciones: v }))}
              placeholder={t('profile.deliveryPlaceholder')}
              placeholderTextColor="#4a6a8a"
              multiline
            />

            <View style={styles.formBotones}>
              <TouchableOpacity style={styles.cancelarBtn} onPress={() => setEditandoDireccion(false)} disabled={guardando}>
                <Text style={styles.cancelarBtnText}>{t('profile.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.guardarBtn} onPress={guardarDireccion} disabled={guardando}>
                {guardando ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.guardarBtnText}>{t('profile.save')}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        ) : direccion ? (
          <View style={styles.direccionCard}>
            <Text style={styles.direccionNombre}>{direccion.nombre}</Text>
            <Text style={styles.direccionLinea}>{direccion.direccion}</Text>
            {/* FIX: referencia mostrada en la vista de dirección */}
            {direccion.referencia ? <Text style={styles.direccionLinea}>{direccion.referencia}</Text> : null}
            <Text style={styles.direccionLinea}>{direccion.ciudad}, {direccion.codigo_postal}</Text>
            <Text style={styles.direccionLinea}>{direccion.pais}</Text>
            {direccion.telefono && <Text style={styles.direccionTel}>{direccion.telefono}</Text>}
            <TouchableOpacity style={styles.editarBtn} onPress={abrirEdicion}>
              <Text style={styles.editarBtnText}>{t('profile.editAddress')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyEmoji}>📍</Text>
            <Text style={styles.emptyText}>{t('profile.noAddress')}</Text>
            <Text style={styles.emptySubtext}>{t('profile.addressRequestedAtCompletion')}</Text>
            <TouchableOpacity style={[styles.editarBtn, { marginTop: 16 }]} onPress={abrirEdicion}>
              <Text style={styles.editarBtnText}>{t('profile.addAddress')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Conexiones: Strava y Garmin (Garmin solo si el servidor la habilita) */}
      <ConexionesSection
        tourRef={refTourStrava}
        stravaConectado={stravaConectado}
        onConectarStrava={conectarStrava}
        onReconectarStrava={conectarStravaReal}
        onDesconectarStrava={desconectarStrava}
        onComoFuncionaStrava={() => setModalStravaVisible(true)}
      />

      <TouchableOpacity style={styles.cerrarButton} accessibilityRole="button" onPress={() => setVerLegal(true)}><Text style={styles.cerrarButtonText}>{t('profile.termsPrivacy')}</Text></TouchableOpacity>
      <Modal visible={verLegal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setVerLegal(false)}><TerminosScreen onVolver={() => setVerLegal(false)} /></Modal>
      <TouchableOpacity style={styles.cerrarButton} onPress={cerrarSesion}>
        <Text style={styles.cerrarButtonText}>{t('profile.signOut')}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.eliminarCuentaBtn} onPress={eliminarCuenta}>
        <Text style={styles.eliminarCuentaBtnText}>{t('profile.deleteAccount')}</Text>
      </TouchableOpacity>

      {progresoCompartir && <KorvaProgressShare reto={progresoCompartir} onClose={() => setProgresoCompartir(null)} />}
      <KorvaCompletedShare nombrePersona={usuario?.name} reto={retoCompartir} onClose={() => setRetoCompartir(null)} />
    </ScrollView></SafeAreaView>
  );
}

const styles = StyleSheet.create({
  completedShareBtn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSoft },
  completedShareText: { fontSize: 12, fontWeight: '800', color: colors.brandOrangeSoft },
  actividadIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.backgroundDeep },
  scroll: { flex: 1, backgroundColor: colors.background },
  container: { paddingBottom: 60, alignItems: 'center' },
  heroBg: { width: '100%', paddingHorizontal: 24, paddingTop: 46, paddingBottom: 12, marginBottom: spacing.sm },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  heroEyebrow: { color: colors.brandOrangeSoft, fontSize: 9, fontWeight: '800', letterSpacing: 1.5, marginBottom: 5 },
  heroSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  editarPerfil: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 10 },
  editarPerfilText: { color: colors.actionBlue, fontSize: 12, fontWeight: '700' },
  avatarWrapper: { marginBottom: 0, position: 'relative' },
  avatar: { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: colors.brandOrangeSoft },
  avatarPlaceholder: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surfaceStrong, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  avatarLetra: { fontSize: 28, fontWeight: 'bold', color: colors.text },
  avatarCamara: { position: 'absolute', bottom: -2, right: -2, backgroundColor: colors.surfaceRaised, borderRadius: 16, padding: 6, borderWidth: 2, borderColor: colors.background },
  bibRow: { flexDirection: 'row', gap: 8 },
  bibBtn: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  bibBtnSecundario: {},
  bibBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 12 },

  nombre: { fontSize: 22, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  email: { fontSize: 13, color: colors.textSoft },
  korvaMundiPerfil: { width: '100%', marginTop: -12, marginBottom: spacing.xxl, paddingHorizontal: spacing.xxl, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 11 },
  korvaMundiPerfilIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.borderSoft, alignItems: 'center', justifyContent: 'center' },
  korvaMundiPerfilTitle: { color: colors.textSoft, fontSize: 12, fontWeight: '800', letterSpacing: 0.2 },
  korvaMundiPerfilMeta: { color: colors.textDim, fontSize: 10, marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xxl, width: '100%', paddingHorizontal: spacing.xxl },
  statCard: { flex: 1, backgroundColor: colors.surfaceSoft, borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center', borderWidth: 1, borderColor: colors.borderSoft },
  statNumero: { fontSize: 22, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  statLabel: { fontSize: 10, color: colors.textSoft, textAlign: 'center', letterSpacing: 0.5 },
  collapseTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, marginTop: 4, marginBottom: 6, borderWidth: 1, borderColor: colors.borderSoft, borderRadius: 12 },
  activitiesHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  activitiesLink: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 4 },
  activitiesLinkText: { color: colors.actionBlue, fontSize: 12, fontWeight: '700' },
  activitiesHint: { color: colors.textMuted, fontSize: 11, marginTop: 2, marginBottom: 12 },
  seccion: { width: '100%', paddingHorizontal: 24, marginBottom: 20 },
  seccionTitulo: { fontSize: 17, fontWeight: '900', color: colors.text, marginBottom: spacing.md },
  retoCard: { backgroundColor: colors.surfaceSoft, borderRadius: radius.lg, padding: spacing.xl, borderWidth: 1, borderColor: colors.borderSoft },
  retoCardTitulo: { flex: 1, fontSize: 20, fontWeight: '900', color: colors.text },
  retoEyebrow: { color: colors.brandOrangeSoft, fontSize: 9, fontWeight: '900', letterSpacing: 1.8, marginBottom: spacing.sm },
  retoTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  retoPctPill: { backgroundColor: colors.backgroundDeep, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 },
  retoMetricRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.lg },
  retoMetric: { color: colors.text, fontSize: 46, lineHeight: 50, fontWeight: '900', letterSpacing: -2 },
  retoMetricUnit: { color: colors.textSoft, fontSize: 14, fontWeight: '800', marginLeft: 5, marginBottom: 6 },
  retoResumen: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
  retoVersionResumen: { color: colors.textSoft, fontSize: 11, fontWeight: '600' },
  retoMetaResumen: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  retoMetaResumenText: { color: colors.textMuted, fontSize: 11 },
  retoRutaBtn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.backgroundDeep, borderWidth: 1, borderColor: colors.borderSoft },
  retoRutaBtnText: { flex: 1, color: colors.textSoft, fontSize: 12, fontWeight: '800' },
  retoDetailsToggle: { minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  retoDetailsLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  retoSettings: { backgroundColor: colors.backgroundDeep, borderRadius: 14, padding: 12, marginBottom: 8 },
  retoActions: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderColor: colors.borderSoft, paddingTop: 4 },
  secondaryActionText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  retoActionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  challengeAction: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  retoProgressWrapper: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  retoProgressBar: { width: '100%', height: 3, backgroundColor: colors.borderSoft, borderRadius: 3, marginBottom: spacing.lg, overflow: 'hidden' },
  retoProgressFill: { height: 3, backgroundColor: colors.brandOrange, borderRadius: 3 },
  retoProgressPct: { fontSize: 11, fontWeight: '900', color: colors.brandOrange },
  retoKm: { fontSize: 12, color: colors.textMuted, marginTop: -4, marginBottom: spacing.md },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotActivo: { width: 18, backgroundColor: colors.brandOrange },
  modalidadLabel: { fontSize: 9, fontWeight: '900', letterSpacing: 1.5, color: colors.textSoft, marginBottom: spacing.sm },
  modalidadBtns: { flexDirection: 'row', gap: 10 },
  modalidadBtn: { flex: 1, backgroundColor: colors.surfaceSoft, borderRadius: radius.pill, paddingVertical: 9, paddingHorizontal: 10, alignItems: 'center', borderWidth: 1, borderColor: colors.borderSoft },
  modalidadBtnActivo: { borderColor: colors.brandOrange, backgroundColor: colors.surfaceRaised },
  modalidadBtnText: { color: colors.textMuted, fontWeight: 'bold', fontSize: 13 },
  modalidadBtnTextActivo: { color: colors.text },
  metaSeparador: { height: 1, backgroundColor: colors.borderSoft, marginVertical: spacing.lg },
  metaHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  metaTitulo: { fontSize: 13, fontWeight: 'bold', color: colors.text },
  metaEditarBtn: { color: colors.actionBlue, fontWeight: '700', fontSize: 12, paddingVertical: 10 },
  metaInputRow: { flexDirection: 'row', gap: 10 },
  metaInput: { flex: 1, backgroundColor: colors.background, borderRadius: 10, padding: 12, color: colors.text, fontSize: 14, borderWidth: 1, borderColor: colors.border },
  metaGuardarBtn: { backgroundColor: colors.brandOrange, borderRadius: 10, padding: 12, alignItems: 'center', justifyContent: 'center' },
  metaGuardarBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 14 },
  metaInfo: { backgroundColor: colors.surfaceSoft, borderRadius: radius.md, padding: spacing.md },
  metaFechaText: { fontSize: 14, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  metaDias: { fontSize: 13, color: colors.brandOrange, fontWeight: 'bold', marginBottom: 4 },
  metaRitmo: { fontSize: 12, color: colors.textSoft },
  metaVacio: { fontSize: 11, lineHeight: 17, color: colors.textMuted, marginTop: 6 },
  nivelCard: { backgroundColor: colors.surfaceSoft, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 },
  nivelEmoji: { fontSize: 36 },
  nivelInfo: { flex: 1 },
  nivelNombre: { fontSize: 18, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  nivelSiguiente: { fontSize: 12, color: colors.textSoft },
  logroCategoria: { marginBottom: 18 },
  logroCatTitulo: { fontSize: 10, fontWeight: 'bold', color: colors.textMuted, letterSpacing: 1.5, marginBottom: 10 },
  logroCard: { backgroundColor: colors.surfaceSoft, borderRadius: 12, padding: 12, alignItems: 'center', minWidth: 72, marginRight: 8 },
  logroEmoji: { fontSize: 22, marginBottom: 4 },
  logroNombre: { fontSize: 9, color: colors.textSoft, textAlign: 'center' },
  logroBloqueado: { backgroundColor: colors.background, borderRadius: 12, padding: 12, alignItems: 'center', minWidth: 72, marginRight: 8, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
  logroBloqueadoEmoji: { fontSize: 22, marginBottom: 4, opacity: 0.4 },
  logroBloqueadoNombre: { fontSize: 9, color: colors.border, textAlign: 'center' },
  logroProximo: { fontSize: 10, color: colors.textMuted, marginTop: 8, fontStyle: 'italic' },
  actividadRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceSoft, borderRadius: 12, padding: 14, marginBottom: 8, gap: 12 },
  actividadEmoji: { fontSize: 22 },
  actividadInfo: { flex: 1 },
  actividadFecha: { fontSize: 13, fontWeight: 'bold', color: colors.text, marginBottom: 2 },
  actividadTipo: { fontSize: 11, color: colors.textSoft },
  actividadKm: { fontSize: 16, fontWeight: 'bold', color: colors.text },
  eliminarBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.backgroundDeep, borderRadius: 12 },
  eliminarBtnText: { color: colors.brandOrange, fontWeight: 'bold', fontSize: 12 },
  verTodasBtn: { paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12 },
  verTodasText: { color: colors.textSoft, fontSize: 13, fontWeight: 'bold' },
  emptyCard: { backgroundColor: colors.surfaceStrong, borderRadius: 16, padding: 24, alignItems: 'center' },
  emptyEmoji: { fontSize: 32, marginBottom: 8 },
  emptyText: { fontSize: 15, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  emptySubtext: { fontSize: 12, color: colors.textSoft, textAlign: 'center' },
  direccionCard: { backgroundColor: colors.surfaceSoft, borderRadius: 16, padding: 20 },
  direccionNombre: { fontSize: 16, fontWeight: 'bold', color: colors.text, marginBottom: 10 },
  direccionLinea: { fontSize: 13, color: colors.textSoft, marginBottom: 5 },
  direccionTel: { fontSize: 13, color: colors.actionBlueStrong, marginTop: 4, marginBottom: 4 },
  editarBtn: { marginTop: 14, borderWidth: 1, borderColor: colors.actionBlueStrong, borderRadius: 10, padding: 10, alignItems: 'center' },
  editarBtnText: { color: colors.actionBlueStrong, fontSize: 13, fontWeight: 'bold' },
  formCard: { backgroundColor: colors.surfaceStrong, borderRadius: 16, padding: 20 },
  formLabel: { fontSize: 12, color: colors.textSoft, marginBottom: 6, marginTop: 12 },
  opcionalTexto: { fontSize: 11, color: colors.textMuted, fontWeight: 'normal' },
  sugerenciasBox: { backgroundColor: colors.background, borderRadius: 10, borderWidth: 1, borderColor: colors.border, marginBottom: 12, overflow: 'hidden' },
  sugerenciaItem: { paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.surfaceStrong },
  sugerenciaTexto: { color: colors.text, fontSize: 13 },
  direccionConfirmadaBox: { backgroundColor: '#0a2a1a', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 12 },
  direccionConfirmadaTexto: { color: colors.success, fontSize: 12, fontWeight: 'bold' },
  input: { backgroundColor: colors.background, borderRadius: 10, borderWidth: 1, borderColor: '#2a3a4a', color: colors.text, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14 },
  formBotones: { flexDirection: 'row', gap: 10, marginTop: 20 },
  cancelarBtn: { flex: 1, borderWidth: 1, borderColor: '#2a3a4a', borderRadius: 10, padding: 12, alignItems: 'center' },
  cancelarBtnText: { color: colors.textMuted, fontWeight: 'bold', fontSize: 14 },
  guardarBtn: { flex: 1, backgroundColor: colors.actionBlueStrong, borderRadius: 10, padding: 12, alignItems: 'center' },
  guardarBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 14 },
  stravaProximoCard: { backgroundColor: colors.surfaceStrong, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: colors.border },
  stravaProximoTitulo: { fontSize: 14, fontWeight: 'bold', color: colors.textMuted, marginBottom: 6 },
  stravaProximoDesc: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
  stravaButton: { backgroundColor: '#FC4C02', paddingVertical: 14, borderRadius: 12, width: '100%', alignItems: 'center', marginBottom: 12 },
  stravaButtonText: { color: colors.text, fontWeight: 'bold', fontSize: 15 },
  stravaConectadoCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.surfaceSoft, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 20, marginBottom: 8, borderWidth: 1, borderColor: '#2a6a2a' },
  stravaConectadoInfo: { flex: 1 },
  stravaConectadoText: { color: colors.success, fontWeight: 'bold', fontSize: 14, marginBottom: 2 },
  stravaConectadoDesc: { fontSize: 11, color: colors.textSoft },
  stravaReconectarText: { color: colors.textMuted, fontSize: 13 },
  stravaInstructivoBtn: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  stravaInstructivoBtnText: { color: colors.textSoft, fontSize: 13 },
  eliminarCuentaBtn: { alignSelf: 'stretch', marginTop: 8, marginHorizontal: 24, paddingVertical: 14, alignItems: 'center', borderRadius: 14, borderWidth: 1, borderColor: '#FF3B30', marginBottom: 8 },
  eliminarCuentaBtnText: { color: '#FF3B30', fontSize: 14, fontWeight: '600' },
  cerrarButton: { borderWidth: 1, borderColor: '#2a3a4a', paddingVertical: 14, borderRadius: 12, alignSelf: 'stretch', alignItems: 'center', paddingHorizontal: 24, marginHorizontal: 24 },
  cerrarButtonText: { color: colors.textMuted, fontWeight: 'bold', fontSize: 15 },
  perfilDeporteCard: { backgroundColor: colors.surfaceStrong, borderRadius: 12, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: colors.actionBlueStrong },
  perfilDeporteTexto: { fontSize: 15, fontWeight: 'bold', color: colors.text },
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
  confirmInfoBox: { backgroundColor: colors.background, borderRadius: 14, padding: 16, marginBottom: 16, gap: 12 },
  confirmInfoTexto: { fontSize: 13, color: colors.textSoft, lineHeight: 20 },
  insigniaCategoria: { marginBottom: 16 },
  insigniaCatTitulo: { fontSize: 12, fontWeight: 'bold', color: colors.textSoft, letterSpacing: 1, marginBottom: 10 },
  insigniaProximo: { fontSize: 11, color: colors.textMuted, marginTop: 8, fontStyle: 'italic' },
  insigniasGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  insigniaCard: { backgroundColor: colors.surfaceStrong, borderRadius: 12, padding: 14, alignItems: 'center', minWidth: 80, marginRight: 8 },
  insigniaEmoji: { fontSize: 28, marginBottom: 6 },
  insigniaNombre: { fontSize: 11, color: colors.textSoft, textAlign: 'center' },
});
