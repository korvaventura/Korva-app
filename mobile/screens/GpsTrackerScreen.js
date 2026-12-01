import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import gpsCore from '../services/gps/gpsCore';
import {
  archivarSesionGpsConfirmada,
  borrarSesionGpsLocal,
  guardarSesionGpsLocal,
  leerSesionGpsLocal,
  recuperarSesionGpsLocal,
} from '../services/gps/gpsPersistence';
import { iniciarGpsBackground, detenerGpsBackground } from '../services/gps/gpsBackgroundTask';
import { sincronizarActividadGps } from '../services/gps/gpsLiveActivity';
import { confirmarActividadGps } from '../services/gps/gpsApi';
import { colors, radius } from '../theme/korvaTheme';
import GpsAventura from '../components/GpsAventura';
import { useTourAccion, useTourTarget } from '../components/tour/Tour';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase';
import { STRAVA_APP, claveAvisoStrava, debeAvisarStrava, TEXTO_AVISO_STRAVA, tiendaStrava } from '../services/gps/avisoStravaCore';
import { useI18n } from '../i18n/I18nContext';

const {
  crearSesionGps,
  agregarPuntoGps,
  pausarSesionGps,
  reanudarSesionGps,
  finalizarSesionGps,
  resumenSesionGps,
} = gpsCore;

const formatearTiempo = (segundos) => {
  const s = Math.max(0, Number(segundos) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = Math.floor(s % 60);
  return h > 0
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

export default function GpsTrackerScreen({ navigation }) {
  const { t, language } = useI18n();
  const sesionRef = useRef(null);
  const arrancandoGpsRef = useRef(false);
  const timerRef = useRef(null);
  const [sesion, setSesion] = useState(null);
  const [estadoGps, setEstadoGps] = useState('listo');
  const [precision, setPrecision] = useState(null);
  const [ahoraMs, setAhoraMs] = useState(Date.now());
  const [deporte, setDeporte] = useState('run');
  const [confirmando, setConfirmando] = useState(false);
  // Dos pantallas: 0 = sólo datos, 1 = mapa del desafío con los datos en chico.
  const { width: anchoVentana } = useWindowDimensions();
  const anchoPagina = anchoVentana - 44;
  const [pagina, setPagina] = useState(0);
  const [mapaTocado, setMapaTocado] = useState(false);
  const paginasRef = useRef(null);
  // Recorrido guiado: resalta las pantallas Datos/Mapa y pasa sola a Mapa.
  const refTourGpsMapa = useTourTarget('gps-mapa');
  useTourAccion('gps-mapa', () => irAPagina(1));
  const irAPagina = (n) => { setMapaTocado(false); setPagina(n); paginasRef.current?.scrollTo({ x: n * anchoPagina, animated: true }); };

  const publicar = (s, { persistir = true } = {}) => {
    sesionRef.current = s;
    setSesion(s);
    if (persistir) guardarSesionGpsLocal(s).catch(() => {});
  };

  const detenerWatcher = async () => {
    await detenerGpsBackground();
  };

  useEffect(() => {
    let activa = true;
    recuperarSesionGpsLocal().then((recuperada) => {
      if (!activa || !recuperada) return;
      publicar(recuperada, { persistir: false });
      setDeporte(recuperada.deporte || 'run');
      setEstadoGps(
        recuperada.estado === 'grabando' ? 'senal'
          : recuperada.estado === 'finalizada' ? 'finalizado'
          : 'pausado'
      );
      setPrecision(recuperada.ultimoPunto?.accuracy != null ? Math.round(recuperada.ultimoPunto.accuracy) : null);
      setAhoraMs(Date.now());
    });
    return () => {
      activa = false;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(async () => {
      const actual = await leerSesionGpsLocal();
      if (!actual || arrancandoGpsRef.current) return;
      sesionRef.current = actual;
      setSesion(actual);
      if (actual.estado === 'grabando' && actual.ultimoPunto) {
        setEstadoGps('senal');
        setPrecision(actual.ultimoPunto.accuracy != null ? Math.round(actual.ultimoPunto.accuracy) : null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (sesion?.estado === 'grabando') {
      timerRef.current = setInterval(() => setAhoraMs(Date.now()), 1000);
      return () => {
        clearInterval(timerRef.current);
        timerRef.current = null;
      };
    }
  }, [sesion?.estado]);

  const escucharUbicacion = async () => {
    if (Platform.OS === 'android' && AppState.currentState !== 'active') {
      throw Object.assign(new Error('Volvé a Korva y tocá el botón de nuevo.'), { code: 'KORVA_GPS_APP_INACTIVA' });
    }
    await iniciarGpsBackground();
    setEstadoGps('buscando');
  };

  // Strava conectado: avisar (una vez, o hasta que lo silencie) que no grabe la misma salida dos veces.
  const [strava, setStrava] = useState({ conectado: false, silenciado: true, userId: null });
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const uid = session?.user?.id;
        if (!uid) return;
        const { data } = await supabase.from('users').select('strava_token').eq('id', uid).single();
        const silenciado = (await AsyncStorage.getItem(claveAvisoStrava(uid))) === '1';
        if (vivo) setStrava({ conectado: !!data?.strava_token, silenciado, userId: uid });
      } catch {
        // Sin dato de Strava el GPS funciona igual, sólo sin el aviso.
      }
    })();
    return () => { vivo = false; };
  }, []);

  const iniciarConAviso = () => {
    if (!debeAvisarStrava({ stravaConectado: strava.conectado, silenciado: strava.silenciado })) { iniciar(); return; }
    Alert.alert(t('gps.stravaTitle'), language === 'en' ? t('gps.stravaCopy') : TEXTO_AVISO_STRAVA, [
      { text: t('gps.openStrava'), style: 'cancel', onPress: async () => {
        navigation?.goBack?.();
        try { await Linking.openURL(STRAVA_APP); } catch { Linking.openURL(tiendaStrava(Platform.OS)).catch(() => {}); }
      } },
      { text: t('gps.recordWithKorva'), onPress: () => iniciar() },
      { text: t('gps.dontWarnAgain'), onPress: () => {
        setStrava((s) => ({ ...s, silenciado: true }));
        if (strava.userId) AsyncStorage.setItem(claveAvisoStrava(strava.userId), '1').catch(() => {});
        iniciar();
      } },
    ]);
  };

  const iniciar = async () => {
    if (arrancandoGpsRef.current || sesionRef.current) return;
    arrancandoGpsRef.current = true;
    let intentoGuardado = false;
    try {
      const servicios = await Location.hasServicesEnabledAsync();
      if (!servicios) {
        Alert.alert(t('gps.locationOffTitle'), t('gps.locationOffCopy'));
        return;
      }
      const permiso = await Location.requestForegroundPermissionsAsync();
      if (permiso.status !== 'granted') {
        Alert.alert(t('gps.locationPermissionTitle'), t('gps.locationPermissionCopy'));
        return;
      }
      const permisoBackground = await Location.requestBackgroundPermissionsAsync();
      if (permisoBackground.status !== 'granted') {
        Alert.alert(t('gps.backgroundPermissionTitle'), t('gps.backgroundPermissionCopy'));
        return;
      }
      const nueva = crearSesionGps({ deporte, ahoraMs: Date.now() });
      await guardarSesionGpsLocal(nueva);
      intentoGuardado = true;
      await escucharUbicacion();
      publicar(nueva, { persistir: false });
      sincronizarActividadGps(nueva, { transition: true, language });
      setAhoraMs(Date.now());
      setPrecision(null);
    } catch (e) {
      if (intentoGuardado) {
        await detenerWatcher().catch(error => console.warn('GPS: error al detener', error));
        await borrarSesionGpsLocal().catch(error => console.warn('GPS: error al limpiar el intento', error));
      }
      setEstadoGps('error');
      console.warn('KORVA_GPS_START_DIAGNOSTICO', e?.code, e?.message);
      Alert.alert(t('gps.unavailableTitle'), language === 'en' ? e?.code === 'KORVA_GPS_APP_INACTIVA' ? t('gps.openAppAgain') : t('gps.startError') : e?.message || t('gps.startError'));
    } finally {
      arrancandoGpsRef.current = false;
    }
  };


  const pausar = async () => {
    await detenerWatcher();
    const ultima = (await leerSesionGpsLocal()) || sesionRef.current;
    const pausada = pausarSesionGps(ultima, Date.now());
    await guardarSesionGpsLocal(pausada);
    publicar(pausada, { persistir: false });
    sincronizarActividadGps(pausada, { transition: true, language });
    setEstadoGps('pausado');
  };

  const reanudar = async () => {
    if (arrancandoGpsRef.current) return;
    arrancandoGpsRef.current = true;
    let pausada;
    let intentoGuardado = false;
    try {
      pausada = (await leerSesionGpsLocal()) || sesionRef.current;
      if (pausada?.estado !== 'pausada') return;
      const reanudada = reanudarSesionGps(pausada, Date.now());
      await guardarSesionGpsLocal(reanudada);
      intentoGuardado = true;
      await escucharUbicacion();
      publicar(reanudada, { persistir: false });
      sincronizarActividadGps(reanudada, { transition: true, language });
      setAhoraMs(Date.now());
    } catch (e) {
      if (intentoGuardado) {
        await detenerWatcher().catch(error => console.warn('GPS: error al detener', error));
        await guardarSesionGpsLocal(pausada).catch(error => console.warn('GPS: error al recuperar la pausa', error));
      }
      setEstadoGps('pausado');
      console.warn('KORVA_GPS_RESUME_DIAGNOSTICO', e?.code, e?.message);
      Alert.alert(t('gps.unavailableTitle'), language === 'en' ? t('gps.resumeError') : e?.message || t('gps.resumeError'));
    } finally {
      arrancandoGpsRef.current = false;
    }
  };

  const finalizar = async () => {
    if (arrancandoGpsRef.current) return;
    await detenerWatcher();
    const ultima = (await leerSesionGpsLocal()) || sesionRef.current;
    const fin = finalizarSesionGps(ultima, Date.now());
    await guardarSesionGpsLocal(fin);
    publicar(fin, { persistir: false });
    sincronizarActividadGps(fin, { transition: true, language });
    setEstadoGps('finalizado');
  };

  const resumenBase = resumenSesionGps(sesion);
  const segundosVista = sesion?.estado === 'grabando'
    ? Math.round((
        sesion.duracionActivaMs +
        Math.max(0, ahoraMs - (sesion.tramoActivoDesdeMs || sesion.ultimoTickMs || ahoraMs))
      ) / 1000)
    : resumenBase.duration_seconds;

  const etiquetaGps = estadoGps === 'buscando' ? t('gps.searching')
    : estadoGps === 'senal' ? `${t('gps.ready')} ✓${precision != null ? ` · ±${precision} m` : ''}`
    : estadoGps === 'pausado' ? t('gps.paused')
    : estadoGps === 'finalizado' ? t('gps.finished')
    : estadoGps === 'error' ? t('gps.unavailableTitle')
    : t('gps.readyToGo');

  const confirmar = async () => {
    if (!sesion || sesion.estado !== 'finalizada' || confirmando) return;
    setConfirmando(true);
    try {
      const data = await confirmarActividadGps(sesion, resumenSesionGps(sesion));
      // Conservamos el trazado confirmado antes de limpiar la sesión activa.
      // Así el recorrido no se pierde mientras el backend aún no persiste rutas.
      await archivarSesionGpsConfirmada(sesion, data);
      await borrarSesionGpsLocal();
      publicar(null, { persistir: false });
      setEstadoGps('listo');
      setPrecision(null);
      const actividadGuardada = data.actividad || null;
      if (actividadGuardada?.id) {
        navigation.replace('DetalleActividad', {
          actividad: actividadGuardada,
          recienGuardada: true,
          rutaGpsDisponible: data.ruta_guardada === true,
        });
      } else {
        Alert.alert(
          data.idempotente ? t('gps.confirmDuplicateTitle') : t('gps.confirmSavedTitle'),
          data.idempotente ? t('gps.confirmDuplicateCopy') : t('gps.confirmSavedCopy')
        );
        navigation.goBack();
      }
    } catch (e) {
      if (
        e?.status === 400 &&
        e?.message === 'Recorrido GPS inv?lido o insuficiente.'
      ) {
        Alert.alert(
          language === 'en' ? 'Insufficient GPS distance' : 'Recorrido GPS insuficiente',
          language === 'en'
            ? 'At least 10 meters of valid GPS movement are required to save this activity.'
            : 'Se necesitan al menos 10 metros de recorrido GPS v?lido para registrar la actividad.'
        );
      } else {
        Alert.alert(
          t('gps.pendingTitle'),
          t('gps.pendingCopy')
        );
      }
    } finally {
      setConfirmando(false);
    }
  };

  const nombreDeporte = t(deporte === 'ride' ? 'gps.cycling' : 'gps.recording');
  const velocidadKmh = segundosVista > 0
    ? resumenBase.distancia_km / (segundosVista / 3600)
    : 0;
  const ritmoTotalSeg = resumenBase.distancia_km > 0
    ? Math.round(segundosVista / resumenBase.distancia_km)
    : 0;
  const ritmoTexto = ritmoTotalSeg > 0 && Number.isFinite(ritmoTotalSeg)
    ? `${Math.floor(ritmoTotalSeg / 60)}:${String(ritmoTotalSeg % 60).padStart(2, '0')} /km`
    : '--';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Korva GPS</Text>
        <View style={styles.back} />
      </View>

      <View style={styles.paginas} ref={refTourGpsMapa} collapsable={false}>
      <ScrollView
        ref={paginasRef}
        style={styles.paginas}
        horizontal
        pagingEnabled
        scrollEnabled={!mapaTocado}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => { setMapaTocado(false); setPagina(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, anchoPagina))); }}
      >
      <ScrollView style={{ width: anchoPagina }} showsVerticalScrollIndicator={false}>
      {!sesion && (
        <View style={styles.sportRow}>
          {[
            ['run', t('gps.recording'), 'footsteps-outline'],
            ['ride', t('gps.cycling'), 'bicycle-outline'],
          ].map(([value, label, icon]) => (
            <TouchableOpacity
              key={value}
              style={[styles.sportOption, deporte === value && styles.sportOptionActive]}
              onPress={() => setDeporte(value)}
            >
              <Ionicons name={icon} size={18} color={deporte === value ? colors.text : colors.textSoft} />
              <Text style={[styles.sportText, deporte === value && styles.sportTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={styles.statusRow}>
        <View style={[styles.dot, estadoGps === 'senal' && styles.dotActivo]} />
        <Text style={styles.statusText}>{etiquetaGps}</Text>
      </View>

      <View style={styles.hero}>
        <Text style={styles.label}>{t('gps.distance')}</Text>
        <Text style={styles.distance}>{resumenBase.distancia_km.toFixed(2)}</Text>
        <Text style={styles.unit}>km</Text>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{formatearTiempo(segundosVista)}</Text>
          <Text style={styles.statLabel}>{t('gps.time')}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.stat}>
          <Text style={styles.statValue}>
            {deporte === 'ride' ? (velocidadKmh > 0 ? `${velocidadKmh.toFixed(1)} km/h` : '--') : ritmoTexto}
          </Text>
          <Text style={styles.statLabel}>{t(deporte === 'ride' ? 'gps.speed' : 'gps.pace')}</Text>
        </View>
      </View>

      <View style={styles.note}>
        <Ionicons name="shield-checkmark-outline" size={20} color={colors.textSoft} />
        <Text style={styles.noteText}>
          {sesion ? t('gps.backgroundNote') : t('gps.confirmNote')}
        </Text>
      </View>
      {strava.conectado && !sesion && (
        <Text style={styles.stravaLinea}>{t('gps.stravaConnected')}</Text>
      )}
      </ScrollView>

      <View style={{ width: anchoPagina }}>
        {pagina === 1 && (
          <GpsAventura
            kmSesion={resumenBase.distancia_km}
            distanciaTxt={resumenBase.distancia_km.toFixed(2)}
            tiempoTxt={formatearTiempo(segundosVista)}
            ritmoTxt={deporte === 'ride' ? (velocidadKmh > 0 ? velocidadKmh.toFixed(1) : '--') : ritmoTexto.replace(' /km', '')}
            ritmoLabel={deporte === 'ride' ? 'KM/H' : t('gps.pace')}
            onInteraccionMapa={setMapaTocado}
          />
        )}
      </View>
      </ScrollView>
      </View>

      <View style={styles.puntos}>
        {[t('gps.dataTab'), t('gps.mapTab')].map((nombre, i) => (
          <TouchableOpacity key={nombre} onPress={() => irAPagina(i)} style={[styles.puntoBoton, pagina === i && styles.puntoBotonActivo]} accessibilityRole="button">
            <Text style={[styles.puntoTxt, pagina === i && styles.puntoTxtActivo]}>{nombre}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.controls}>
        {!sesion && (
          <TouchableOpacity style={styles.primary} onPress={iniciarConAviso}>
            <Ionicons name="play" size={22} color={colors.text} />
            <Text style={styles.primaryText}>{t('gps.start')}</Text>
          </TouchableOpacity>
        )}

        {sesion?.estado === 'grabando' && (
          <View style={styles.controlRow}>
            <TouchableOpacity style={styles.secondary} onPress={pausar}>
              <Ionicons name="pause" size={24} color={colors.text} />
              <Text style={styles.secondaryText}>{t('gps.pause')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.finish} onPress={finalizar}>
              <Ionicons name="stop" size={24} color={colors.text} />
              <Text style={styles.secondaryText}>{t('gps.finish')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {sesion?.estado === 'pausada' && (
          <View style={styles.controlRow}>
            <TouchableOpacity style={styles.primarySmall} onPress={reanudar}>
              <Ionicons name="play" size={24} color={colors.text} />
              <Text style={styles.secondaryText}>{t('islandiaPage.resume')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.finish} onPress={finalizar}>
              <Ionicons name="stop" size={24} color={colors.text} />
              <Text style={styles.secondaryText}>{t('gps.finish')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {sesion?.estado === 'finalizada' && (
          <View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>{t('gps.summary')}</Text>
              <Text style={styles.summarySport}>{nombreDeporte}</Text>
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryValue}>{resumenBase.distancia_km.toFixed(2)} km</Text>
                  <Text style={styles.summaryLabel}>{t('gps.distance')}</Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryValue}>{formatearTiempo(resumenBase.duration_seconds)}</Text>
                  <Text style={styles.summaryLabel}>{t('gps.activeTime')}</Text>
                </View>
              </View>
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryValue}>{deporte === 'ride' ? `${velocidadKmh.toFixed(1)} km/h` : ritmoTexto}</Text>
                  <Text style={styles.summaryLabel}>{t(deporte === 'ride' ? 'gps.averageSpeed' : 'gps.averagePace')}</Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryValue}>{resumenBase.puntos}</Text>
                  <Text style={styles.summaryLabel}>{t('gps.gpsPoints')}</Text>
                </View>
              </View>
            </View>
            <View style={styles.controlRow}>
              <TouchableOpacity style={styles.secondary} onPress={() => {
                publicar(null);
                borrarSesionGpsLocal().catch(() => {});
                setEstadoGps('listo');
                setPrecision(null);
              }}>
                <Text style={styles.secondaryText}>{t('gps.discard')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primarySmall, confirmando && styles.disabled]}
                disabled={confirmando}
                onPress={confirmar}
              >
                <Ionicons name="checkmark" size={22} color={colors.text} />
                <Text style={styles.secondaryText}>{confirmando ? t('gps.saving') : t('gps.confirm')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.backgroundDeep, paddingHorizontal: 22, paddingTop: 54 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  sportRow: { flexDirection: 'row', gap: 8, marginTop: 24 },
  sportOption: { flex: 1, height: 46, borderRadius: radius.md, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.borderSoft, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  sportOptionActive: { backgroundColor: colors.surfaceRaised, borderColor: colors.brandOrange },
  sportText: { color: colors.textSoft, fontSize: 12, fontWeight: '700' },
  sportTextActive: { color: colors.text },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 30 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.textMuted, marginRight: 8 },
  dotActivo: { backgroundColor: colors.success },
  statusText: { color: colors.textSoft, fontSize: 13 },
  hero: { alignItems: 'center', marginTop: 56 },
  label: { color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 2.5 },
  distance: { color: colors.text, fontSize: 84, lineHeight: 92, fontWeight: '700', letterSpacing: -4, marginTop: 8 },
  unit: { color: colors.textSoft, fontSize: 18, marginTop: -4 },
  statsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 54, backgroundColor: colors.background, borderRadius: 18, paddingVertical: 22 },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { color: colors.text, fontSize: 24, fontWeight: '700' },
  statLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginTop: 7 },
  divider: { width: 1, height: 38, backgroundColor: colors.surfaceStrong },
  note: { flexDirection: 'row', gap: 10, backgroundColor: colors.background, borderRadius: 14, padding: 15, marginTop: 18, alignItems: 'center' },
  noteText: { color: colors.textSoft, fontSize: 12, lineHeight: 17, flex: 1 },
  summaryCard: { backgroundColor: colors.background, borderRadius: 18, padding: 18, marginBottom: 12 },
  summaryTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  summarySport: { color: colors.textSoft, fontSize: 13, marginTop: 3, marginBottom: 16 },
  summaryRow: { flexDirection: 'row', marginTop: 10 },
  summaryItem: { flex: 1 },
  summaryValue: { color: colors.text, fontSize: 17, fontWeight: '700' },
  summaryLabel: { color: colors.textMuted, fontSize: 9, fontWeight: '700', letterSpacing: 1, marginTop: 4 },
  controls: { paddingBottom: 38, paddingTop: 10 },
  stravaLinea: { color: colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 10 },
  paginas: { flex: 1 },
  puntos: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingTop: 8 },
  puntoBoton: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.background },
  puntoBotonActivo: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.brandOrange },
  puntoTxt: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  puntoTxtActivo: { color: colors.text },
  primary: { height: 58, borderRadius: 18, backgroundColor: colors.brandOrange, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.text, fontSize: 16, fontWeight: '700' },
  controlRow: { flexDirection: 'row', gap: 12 },
  secondary: { flex: 1, height: 58, borderRadius: 18, backgroundColor: colors.surfaceStrong, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  primarySmall: { flex: 1, height: 58, borderRadius: 18, backgroundColor: colors.brandOrange, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  finish: { flex: 1, height: 58, borderRadius: 18, backgroundColor: '#B23A3A', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.55 },
});
