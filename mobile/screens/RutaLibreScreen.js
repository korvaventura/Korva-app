import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import MapaRecorrido from './MapaRecorrido';
import KorvaProgressShare from '../components/KorvaProgressShare';
import HistorialActividades from '../components/HistorialActividades';
const { fetchConTiempo } = require('../services/fetchConTiempo');
import useRutaLibre from '../services/useRutaLibre';
import { consultarRutaLibre } from '../services/rutasLibresApi';
import { supabase } from '../supabase';
import { colors, radius, spacing } from '../theme/korvaTheme';
import { localeForLanguage, useI18n } from '../i18n/I18nContext';

const { formatoKm, urlsFondo, ISLANDIA } = require('../services/compartirCore');
const islandiaHistoria = require('../services/desafios/islandia');

const BACKEND_URL = 'https://korva-app-production.up.railway.app';
const VERDE = '#78DEC5';
const formatearFecha = (f, locale) => (f ? new Date(f).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : '');

// Islandia con el mismo formato que la historia de cualquier desafío:
// progreso, tu ruta, actividades registradas (con compartir). Verde = ruta libre.
export default function RutaLibreScreen({ navigation, route }) {
  const abrirRuta = route?.params?.abrirRuta === true;
  const { t, language } = useI18n();
  const locale = localeForLanguage(language);
  const { estado, actualizar } = useRutaLibre();
  const [compartiendo, setCompartiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [actividades, setActividades] = useState([]);
  const [cargandoAct, setCargandoAct] = useState(true);
  const [errorAct, setErrorAct] = useState(false);
  const [intentoAct, setIntentoAct] = useState(0);
  const [mapaActivo, setMapaActivo] = useState(false);
  const [verCapitulos, setVerCapitulos] = useState(false);
  const scroll = useRef(null), scrollY = useRef(0), pendiente = useRef(false), vivo = useRef(false);
  const rutaY = useRef(0);
  // "Ver mapa": igual que en los demás desafíos, la pantalla baja sola hasta el mapa.
  useEffect(() => {
    if (!abrirRuta) return undefined;
    const t = setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, rutaY.current - 12), animated: true }), 450);
    return () => clearTimeout(t);
  }, [abrirRuta]);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  useEffect(() => { urlsFondo(ISLANDIA.titulo).forEach((u) => Image.prefetch(u).catch(() => {})); }, []);

  const p = estado.datos?.participacion;
  const activa = !!p && !p.abandonado;
  const km = Number(p?.km) || 0;
  const pct = Math.min(100, Number(p?.porcentaje) || 0);
  const reto = { challenge_id: ISLANDIA.id, challenge: ISLANDIA.titulo, km_completados: km, distancia_total: ISLANDIA.km, libre: true };

  // Salidas que cuentan para Islandia: las posteriores a su inicio.
  useEffect(() => {
    if (!activa || !p?.started_at) { setCargandoAct(false); setActividades([]); return; }
    let vigente = true;
    (async () => {
      setErrorAct(false);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const res = await fetchConTiempo(`${BACKEND_URL}/actividades`, { headers: { Authorization: `Bearer ${session.access_token}` } });
        if (!res.ok) throw new Error('No pudimos cargar tus actividades.');
        const lista = await res.json();
        const desde = new Date(p.started_at);
        if (vigente) setActividades((Array.isArray(lista) ? lista : []).filter((a) => a && !a.excluida && new Date(a.recorded_at) >= desde));
      } catch {
        if (vigente) setErrorAct(true);
      } finally {
        if (vigente) setCargandoAct(false);
      }
    })();
    return () => { vigente = false; };
  }, [activa, p?.started_at, p?.km, intentoAct]);

  const actuar = async (accion) => {
    if (pendiente.current || !estado.datos) return;
    pendiente.current = true; setGuardando(true); setError('');
    try {
      await consultarRutaLibre({ userId: estado.datos.userId, accion,
        body: accion === 'aceptar' ? { acepto: true, version: estado.datos.ruta.aceptacion_version } : {} });
      if (vivo.current) await actualizar();
    } catch (e) { if (vivo.current) setError(language === 'en' ? t('islandiaPage.pageError') : e.message); }
    finally { pendiente.current = false; if (vivo.current) setGuardando(false); }
  };
  const aceptar = () => Alert.alert(t('islandiaPage.startTitle'), t('islandiaPage.startCopy'),
    [{ text: t('challengeHistory.cancel'), style: 'cancel' }, { text: t('islandiaPage.startAction'), onPress: () => actuar('aceptar') }]);
  const dejar = () => Alert.alert(t('islandiaPage.leaveTitle'), t('islandiaPage.leaveCopy'),
    [{ text: t('challengeHistory.cancel'), style: 'cancel' }, { text: t('islandiaPage.leaveAction'), onPress: () => actuar('dejar') }]);

  const bloquearMapa = useCallback((on) => { setMapaActivo(on); scroll.current?.setNativeProps?.({ scrollEnabled: !on }); }, []);
  const mostrarHistoria = useCallback((historia) => {
    bloquearMapa(false);
    const nativo = scroll.current?.getNativeScrollRef?.() || scroll.current;
    nativo?.measureInWindow?.((_x, top) => historia?.measureInWindow?.((_hx, y) => {
      scroll.current?.scrollTo({ y: Math.max(0, scrollY.current + y - top - 16), animated: true });
    }));
  }, [bloquearMapa]);

  const textoEstado = p?.estado === 'elegida' ? t('islandiaPage.waitingFirst')
    : p?.estado === 'pausada' ? t('islandiaPage.paused')
    : p?.estado === 'completada' ? t('islandiaPage.completed') : null;

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.contenido} scrollEnabled={!mapaActivo}
        onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={16}
        canCancelContentTouches onTouchEnd={() => bloquearMapa(false)} onTouchCancel={() => bloquearMapa(false)}>
        <TouchableOpacity style={s.volver} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel={t('islandiaPage.back')}>
          <Ionicons name="arrow-back" size={20} color={colors.actionBlue} />
          <Text style={s.volverTexto}>{t('islandiaPage.back')}</Text>
        </TouchableOpacity>

        <Text style={s.eyebrow}>{activa ? 'HISTORIA DEL DESAFÍO' : 'RUTA LIBRE · SIN COSTO'}</Text>
        <Text style={s.titulo}>Islandia · Ring Road</Text>
        <Text style={s.subtitulo}>{t('islandiaPage.freeRoute')}</Text>

        {estado.cargando ? <ActivityIndicator color={VERDE} style={{ marginVertical: spacing.xl }} />
          : estado.error ? (
            <View style={s.tarjeta}>
              <Text style={s.error}>{estado.error}</Text>
              <TouchableOpacity onPress={actualizar}><Text style={s.link}>{t('islandiaPage.retry')}</Text></TouchableOpacity>
            </View>
          ) : activa ? (
            <View style={s.tarjeta}>
              <View style={s.filaKm}>
                <Text style={s.km}>{formatoKm(km)} km</Text>
                <View style={s.pill}>
                  {pct >= 100 && <Ionicons name="checkmark" size={16} color={VERDE} />}
                  <Text style={s.pct}>{pct > 0 && pct < 1 ? '<1' : Math.floor(pct)}%</Text>
                </View>
              </View>
              <View style={s.barra}><View style={[s.relleno, { width: `${pct}%` }]} /></View>
              <Text style={s.total}>{t('islandiaPage.totalDistance')}</Text>
              {Number(p.km_movimiento_diario) > 0 && (
                <View style={s.desglose}>
                  <Text style={s.desgloseTitulo}>{t('islandiaPage.progressBreakdown')}</Text>
                  <View style={s.desgloseFila}><Text style={s.desgloseLabel}>{t('history.activities')}</Text><Text style={s.desgloseValor}>{formatoKm(km - Number(p.km_movimiento_diario))} km</Text></View>
                  <View style={s.desgloseFila}><Text style={s.desgloseLabel}>{t('challengeHistory.dailyMovement')}</Text><Text style={s.desgloseValor}>{formatoKm(p.km_movimiento_diario)} km</Text></View>
                </View>
              )}
              {!!textoEstado && <Text style={s.estado}>{textoEstado}</Text>}
              {p.started_at && <Text style={s.fecha}>{t('challengeHistory.started').replace('{date}', formatearFecha(p.started_at, locale))}</Text>}
              {!abrirRuta && (
                <View style={s.rapidas}>
                  <TouchableOpacity style={s.rapida} accessibilityRole="button" onPress={() => navigation.push('RutaLibre', { abrirRuta: true })}>
                    <Ionicons name="map-outline" size={17} color={colors.actionBlue} /><Text style={s.rapidaTexto}>{t('islandiaPage.viewMap')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.rapida} accessibilityRole="button" onPress={() => setCompartiendo(true)}>
                    <Ionicons name="share-outline" size={17} color={colors.actionBlue} /><Text style={s.rapidaTexto}>{t('islandiaPage.share')}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ) : (
            <TouchableOpacity style={s.boton} disabled={guardando} onPress={aceptar}>
              <Text style={s.botonTexto}>{p?.abandonado ? t('islandiaPage.resumeRoute') : t('islandiaPage.startRoute')}</Text>
            </TouchableOpacity>
          )}
        {guardando && <ActivityIndicator color={VERDE} />}
        {!!error && <Text style={s.error}>{error}</Text>}

        {/* Lo más usado primero: las salidas, con su botón para compartir. */}
        {!abrirRuta && activa && (
          <HistorialActividades actividades={actividades} cargando={cargandoAct} error={errorAct} onReintentar={() => { setCargandoAct(true); setIntentoAct((n) => n + 1); }} distanciaTotal={1400} reto={reto} navigation={navigation} />
        )}

        {(abrirRuta || !activa) && (
          <View style={s.seccion} onLayout={(e) => { rutaY.current = e.nativeEvent.layout.y; }}>
            <View style={s.seccionFila}>
              <Ionicons name="map-outline" size={19} color={colors.actionBlue} />
              <Text style={s.seccionTitulo}>{t('islandiaPage.yourRoute')}</Text>
            </View>
            <Text style={s.seccionSub}>{t('islandiaPage.routeCopy')}</Text>
            {abrirRuta ? (
              <MapaRecorrido challengeId={ISLANDIA.id} challengeTitle={ISLANDIA.titulo} kmCompletados={km}
                distanciaTotal={1400} porcentaje={pct} actividades={actividades} fullscreen onInteraccionMapa={bloquearMapa} onHistoriaAbierta={mostrarHistoria} />
            ) : (
              <TouchableOpacity style={s.abrirMapa} accessibilityRole="button" onPress={() => navigation.push('RutaLibre', { abrirRuta: true })}>
                <Ionicons name="map-outline" size={18} color={colors.actionBlue} />
                <Text style={s.abrirMapaTexto}>{t('islandiaPage.openMap')}</Text>
                <Ionicons name="chevron-forward" size={18} color={colors.actionBlue} />
              </TouchableOpacity>
            )}
            {abrirRuta && <Text style={s.nota}>{t('islandiaPage.mapNote')}</Text>}
          </View>
        )}

        {!abrirRuta && (
          <View style={s.capitulos}>
            <TouchableOpacity style={s.capitulosCabecera} onPress={() => setVerCapitulos((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: verCapitulos }}>
              <Text style={s.capitulosTitulo}>{t('islandiaPage.chapters')}</Text>
              <Ionicons name={verCapitulos ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
            </TouchableOpacity>
            {verCapitulos && islandiaHistoria.capitulos.map((c) => (
              <Text key={c.id} style={s.capitulo}><Text style={s.capituloNum}>{c.numero}  </Text>{language === 'en' ? t(`islandiaPage.chapter.${c.id}`) : c.nombre}</Text>
            ))}
          </View>
        )}

        {!abrirRuta && activa && p.estado !== 'completada' && (
          <View style={s.opciones}>
            <Text style={s.opcionesTitulo}>{t('islandiaPage.options')}</Text>
            <TouchableOpacity disabled={guardando} onPress={() => actuar(p.pausado ? 'reanudar' : 'pausar')}><Text style={s.accionSec}>{p.pausado ? t('islandiaPage.resume') : t('islandiaPage.pause')}</Text></TouchableOpacity>
            <TouchableOpacity disabled={guardando} onPress={dejar}><Text style={s.accionSec}>{t('islandiaPage.leaveAction')}</Text></TouchableOpacity>
          </View>
        )}
      </ScrollView>
      {compartiendo && <KorvaProgressShare reto={{ titulo: ISLANDIA.titulo, km, total: 1400, challenge_id: ISLANDIA.id }} onClose={() => setCompartiendo(false)} />}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1, backgroundColor: colors.background },
  contenido: { paddingHorizontal: spacing.xxl, paddingTop: spacing.sm, paddingBottom: spacing.xxxl },
  volver: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.lg, marginBottom: spacing.md },
  volverTexto: { color: colors.actionBlue, fontSize: 14, fontWeight: '700' },
  eyebrow: { color: VERDE, fontSize: 9, fontWeight: '900', letterSpacing: 2, marginBottom: spacing.sm },
  titulo: { fontSize: 26, fontWeight: '900', color: colors.text, marginBottom: spacing.sm },
  subtitulo: { fontSize: 13, color: colors.textSoft, marginBottom: spacing.xxl },
  tarjeta: { backgroundColor: colors.surfaceSoft, borderRadius: radius.xl, padding: spacing.xl, marginBottom: spacing.lg, borderWidth: 1, borderColor: '#32665C' },
  filaKm: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  km: { fontSize: 38, fontWeight: '900', letterSpacing: -1, color: colors.text },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: colors.backgroundDeep, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  pct: { fontSize: 16, fontWeight: '900', color: VERDE },
  barra: { height: 4, backgroundColor: colors.borderSoft, borderRadius: radius.pill, marginBottom: spacing.sm, overflow: 'hidden' },
  relleno: { height: 4, backgroundColor: VERDE, borderRadius: radius.pill },
  total: { fontSize: 12, color: colors.textMuted },
  desglose: { borderTopWidth: 1, borderColor: colors.borderSoft, marginTop: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm },
  desgloseTitulo: { color: colors.actionBlue, fontSize: 13, fontWeight: '800' },
  desgloseFila: { flexDirection: 'row', justifyContent: 'space-between' },
  desgloseLabel: { color: colors.textMuted, fontSize: 12 },
  desgloseValor: { color: colors.text, fontSize: 12, fontWeight: '700' },
  estado: { fontSize: 12, lineHeight: 18, color: colors.textSoft, marginTop: spacing.md },
  fecha: { fontSize: 11, lineHeight: 16, color: colors.textMuted, marginTop: spacing.md },
  acciones: { borderTopWidth: 1, borderColor: colors.borderSoft, marginTop: spacing.lg, paddingTop: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.md },
  accion: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  accionTexto: { color: VERDE, fontSize: 13, fontWeight: '800' },
  accionesSec: { flexDirection: 'row', gap: spacing.lg },
  accionSec: { color: colors.textMuted, fontSize: 12, fontWeight: '700', paddingVertical: 6 },
  boton: { backgroundColor: colors.brandOrange, borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: spacing.lg },
  botonTexto: { color: colors.text, fontWeight: '800' },
  error: { color: colors.brandOrangeSoft, fontSize: 13, marginVertical: spacing.sm },
  link: { color: colors.actionBlue, fontSize: 14, paddingVertical: spacing.md },
  seccion: { marginBottom: spacing.xl },
  seccionFila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  seccionTitulo: { fontSize: 16, fontWeight: '800', color: colors.text },
  seccionSub: { fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: spacing.xs, marginBottom: spacing.md },
  abrirMapa: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 48, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.borderSoft },
  abrirMapaTexto: { flex: 1, color: colors.actionBlue, fontSize: 14, fontWeight: '800' },
  nota: { color: colors.textMuted, fontSize: 11, lineHeight: 17, marginTop: spacing.md },
  rapidas: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  rapida: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, backgroundColor: colors.backgroundDeep, borderWidth: 1, borderColor: colors.borderSoft },
  rapidaTexto: { color: colors.actionBlue, fontSize: 14, fontWeight: '800' },
  capitulosCabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  opciones: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm, marginBottom: spacing.xl },
  opcionesTitulo: { color: colors.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  capitulos: { borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSoft, padding: spacing.lg, marginTop: spacing.lg, marginBottom: spacing.lg, gap: 6 },
  capitulosTitulo: { color: colors.text, fontSize: 14, fontWeight: '800' },
  capitulo: { color: colors.textSoft, fontSize: 13, lineHeight: 20 },
  capituloNum: { color: VERDE, fontWeight: '900' },
});
