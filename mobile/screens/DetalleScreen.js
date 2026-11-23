import KorvaHelpSheet from '../components/KorvaHelpSheet';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, Image, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/korvaTheme';
import { precioReferencia } from '../utils/precioCatalogo';
import { useState, useRef, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import MapaRecorrido from './MapaRecorrido';
import { versionesDelDesafio, distanciaDeVersion } from '../utils/versionDesafio';
import { useI18n } from '../i18n/I18nContext';
import { localizedChallengeDescription } from '../i18n/challengeCopy';

const COMO_FUNCIONA = [
  { emoji: '1️⃣', title: 'detail.step1.title', body: 'detail.step1.body' },
  { emoji: '2️⃣', title: 'detail.step2.title', body: 'detail.step2.body' },
  { emoji: '3️⃣', title: 'detail.step3.title', body: 'detail.step3.body' },
  { emoji: '4️⃣', title: 'detail.step4.title', body: 'detail.step4.body' },
];


export default function DetalleScreen({ challenge, onVolver, onInscribir }) {
  const { t, language } = useI18n();
  const scrollRef = useRef(null);
  const scrollYRef = useRef(0);
  const mostrarHistoria = useCallback((historia) => {
    if (!historia) return;
    const scroll = scrollRef.current;
    const nativo = scroll?.getNativeScrollRef?.() || scroll;
    nativo?.setNativeProps?.({ scrollEnabled: true });
    setMapaInteractuando(false);
    // Coordenadas de ventana + offset real: funciona en catálogo y desafío,
    // sin alturas estimadas ni timers que compitan con el gesto del mapa.
    nativo?.measureInWindow?.((x, top) => {
      historia.measureInWindow?.((hx, y) => {
        scroll?.scrollTo({ y: Math.max(0, scrollYRef.current + y - top - 16), animated: true });
      });
    });
  }, []);
  const [mapaInteractuando, setMapaInteractuando] = useState(false);
  const gestionarInteraccionMapa = useCallback((activa) => {
    // El mapa embebido comparte página con este scroll. Actualiza también el
    // host nativo en el grant: no espera al siguiente render de React.
    const scroll = scrollRef.current?.getNativeScrollRef?.() || scrollRef.current;
    scroll?.setNativeProps?.({ scrollEnabled: !activa });
    setMapaInteractuando(activa);
  }, []);
  const [modalFaqVisible, setModalFaqVisible] = useState(false);
  const [distanciasAbiertas, setDistanciasAbiertas] = useState(false);
  const [comoFuncionaAbierto, setComoFuncionaAbierto] = useState(false);

  if (!challenge) return null;

  // Versiones Estándar / Extendida: solo distancia, no deporte.
  const versiones = versionesDelDesafio(challenge).filter(v => v.distancia_km !== null);
  const precio = precioReferencia(challenge);
  const galeria = Array.isArray(challenge.galeria) ? challenge.galeria : [];
  const distanciaTotal = distanciaDeVersion(challenge, 'estandar') || versiones[0]?.distancia_km || challenge.total_distance_km || 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
    <ScrollView ref={scrollRef} onScroll={(e) => { scrollYRef.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={16} scrollEnabled={!mapaInteractuando} canCancelContentTouches={true}
      onTouchStart={() => gestionarInteraccionMapa(false)}
      onTouchEnd={() => gestionarInteraccionMapa(false)}
      onTouchCancel={() => gestionarInteraccionMapa(false)}
      onScrollBeginDrag={() => gestionarInteraccionMapa(false)} style={styles.scroll} contentContainerStyle={styles.container}>

      <View style={styles.heroWrapper}>
        {challenge.imagen_portada || challenge.medal_image_url ? (
          <Image source={{ uri: challenge.imagen_portada || challenge.medal_image_url }} style={styles.heroImage} resizeMode={challenge.imagen_portada ? 'cover' : 'contain'} />
        ) : (
          <View style={styles.heroPlaceholder}>
            <Ionicons name="medal-outline" size={64} color={colors.brandOrangeSoft} />
          </View>
        )}
        <TouchableOpacity style={styles.backBtn} onPress={onVolver}>
          <View style={styles.backBtnRow}>
            <Ionicons name="arrow-back" size={14} color={colors.text} />
          <Text style={styles.backBtnText}>{t('detail.back')}</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.heroBadge}>
          <Text style={styles.heroBadgeText}>{t('detail.physicalMedal')}</Text>
        </View>
      </View>

      <View style={styles.seccion}>
        <Text style={styles.deporte}>
          {t('detail.virtualChallenge')}
        </Text>
        <Text style={styles.titulo}>{challenge.title}</Text>
        <Text style={styles.descripcion}>{localizedChallengeDescription(challenge, language)}</Text>
        <View style={styles.physicalLanguageNote} accessibilityRole="text">
          <Ionicons name="information-circle-outline" size={19} color={colors.actionBlue} />
          <Text style={styles.physicalLanguageText}>{t('catalog.physicalLanguageNotice')}</Text>
        </View>
      </View>

      {distanciaTotal > 0 && (
        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>{distanciaTotal} km · {t('detail.atYourPace')}</Text>
          {versiones.length > 1 && (
            <>
              <TouchableOpacity style={styles.distanciasToggle} onPress={() => setDistanciasAbiertas(prev => !prev)} accessibilityRole="button" accessibilityState={{ expanded: distanciasAbiertas }}>
                <Text style={styles.distanciasToggleText}>{t('detail.distanceOptions')}</Text>
                <Ionicons name={distanciasAbiertas ? 'chevron-up' : 'chevron-down'} size={16} color={colors.actionBlue} />
              </TouchableOpacity>
              {distanciasAbiertas && (
                <View>
                  <View style={styles.modalidadesRow}>
                    {versiones.map(v => (
                      <View key={v.version} style={styles.modalidadCard}>
                        <Text style={styles.modalidadLabel}>{v.label}</Text>
                        <Text style={styles.modalidadKm}>{v.distancia_km} km</Text>
                      </View>
                    ))}
                  </View>
                  <Text style={styles.mapaSubtitulo}>{t('detail.distanceCanChange')}</Text>
                </View>
              )}
            </>
          )}
        </View>
      )}


      {/* Primero la propuesta y la medalla; la ruta queda como contenido de exploración. */}
      <View style={styles.comoFuncionaBox}>
        <TouchableOpacity
          style={styles.comoFuncionaToggle}
          onPress={() => setComoFuncionaAbierto(prev => !prev)}
          accessibilityRole="button"
          accessibilityState={{ expanded: comoFuncionaAbierto }}
        >
          <View style={styles.comoFuncionaToggleCopy}>
            <Ionicons name="information-circle-outline" size={19} color={colors.textSoft} />
            <View style={{ flex: 1 }}>
              <Text style={styles.comoFuncionaTitulo}>{t('detail.howItWorks')}</Text>
              {!comoFuncionaAbierto && <Text style={styles.comoFuncionaResumen}>{t('detail.howItWorksSummary')}</Text>}
            </View>
          </View>
          <Ionicons name={comoFuncionaAbierto ? 'chevron-up' : 'chevron-down'} size={17} color={colors.textMuted} />
        </TouchableOpacity>
        {comoFuncionaAbierto && (
          <View style={styles.comoFuncionaContenido}>
            {COMO_FUNCIONA.map((paso, i) => (
              <View key={i} style={styles.pasoRow}>
                <Text style={styles.pasoEmoji}>{i + 1}</Text>
                <View style={styles.pasoInfo}>
                  <Text style={styles.pasoTitulo}>{t(paso.title)}</Text>
                  <Text style={styles.pasoDesc}>{t(paso.body)}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* La aventura es el producto: la ruta aparece antes que la explicación operativa. */}
      <View style={styles.seccionRuta}>
        <View style={styles.rutaHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rutaEyebrow}>{t('detail.exploreAdventure')}</Text>
            <Text style={styles.rutaTitulo}>{t('detail.route')}</Text>
          </View>
          <Ionicons name="map-outline" size={21} color={colors.brandOrangeSoft} />
        </View>
        <Text style={styles.mapaSubtitulo}>{t('detail.checkpoints')}</Text>
        <MapaRecorrido
          kmCompletados={0}
          distanciaTotal={distanciaTotal}
          porcentaje="0"
          challengeId={challenge.id}
          challengeTitle={challenge.title}
          onInteraccionMapa={gestionarInteraccionMapa}
            onHistoriaAbierta={mostrarHistoria}
          fullscreen={true}
        />
      </View>

      {galeria.length > 0 && (
        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>{t('detail.gallery')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {galeria.map((url, i) => (
              <Image key={i} source={{ uri: url }} style={styles.galeriaImg} resizeMode="cover" />
            ))}
          </ScrollView>
        </View>
      )}

      <TouchableOpacity style={styles.faqLinkBtn} onPress={() => setModalFaqVisible(true)}>
        <View style={styles.btnRow}>
          <Ionicons name="help-circle-outline" size={18} color={colors.actionBlue} />
          <Text style={styles.faqLinkText}>{t('detail.faqLink')}</Text>
        </View>
      </TouchableOpacity>

      <View style={styles.ctaWrapper}>
        <Text style={styles.ctaPrecio}>{precio ? `${t('detail.referencePrice')} · ${precio}` : t('detail.storePrice')}</Text>
        <Text style={styles.ctaPrecioArs}>{t('detail.medalIncluded')}</Text>
        <TouchableOpacity style={styles.ctaBtn} onPress={onInscribir}>
          <View style={styles.btnRow}>
            <Text style={styles.ctaBtnText}>{t('detail.viewStore')}</Text>
            <Ionicons name="arrow-forward" size={16} color={colors.text} />
          </View>
        </TouchableOpacity>
        <Text style={styles.ctaSubtexto}>{t('detail.storeConditions')}</Text>
      </View>

    </ScrollView>

      <KorvaHelpSheet visible={modalFaqVisible} onClose={() => setModalFaqVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  container: { paddingBottom: 60 },
  heroWrapper: { position: 'relative', width: '100%', height: 320 },
  heroImage: { width: '100%', height: 320 },
  heroPlaceholder: { width: '100%', height: 320, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' },
  heroPlaceholderText: { fontSize: 80 },
  backBtn: { position: 'absolute', top: 16, left: 20, backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', paddingVertical: 8, borderRadius: 20 },
  backBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 14 },
  heroBadge: { position: 'absolute', bottom: 16, right: 16, backgroundColor: colors.brandOrange, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 },
  heroBadgeText: { color: colors.text, fontWeight: '800', fontSize: 10 },
  seccion: { paddingHorizontal: 24, marginTop: 28 },
  seccionRuta: { paddingHorizontal: 24, marginTop: 22 },
  rutaHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  rutaEyebrow: { color: colors.brandOrangeSoft, fontSize: 9, fontWeight: '900', letterSpacing: 1.6, marginBottom: 3 },
  rutaTitulo: { color: colors.text, fontSize: 21, fontWeight: '900' },
  comoFuncionaBox: { marginHorizontal: 24, marginTop: 24, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.borderSoft },
  comoFuncionaToggle: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 10 },
  comoFuncionaToggleCopy: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  comoFuncionaTitulo: { color: colors.text, fontSize: 14, fontWeight: '800' },
  comoFuncionaResumen: { color: colors.textMuted, fontSize: 10, lineHeight: 15, marginTop: 2 },
  comoFuncionaContenido: { paddingTop: 8, paddingBottom: 6 },
  seccionTitulo: { fontSize: 15, fontWeight: 'bold', color: colors.text, marginBottom: 6 },
  mapaSubtitulo: { fontSize: 12, color: colors.textMuted, marginBottom: 14 },
  deporte: { fontSize: 11, fontWeight: 'bold', color: colors.actionBlue, letterSpacing: 1, marginBottom: 8 },
  titulo: { fontSize: 26, fontWeight: 'bold', color: colors.text, marginBottom: 10 },
  descripcion: { fontSize: 14, color: colors.textSoft, lineHeight: 22 },
  physicalLanguageNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.borderSoft, borderRadius: 12, padding: 12, marginTop: 16 },
  physicalLanguageText: { flex: 1, color: colors.textSoft, fontSize: 12, lineHeight: 18 },
  distanciasToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: 8 },
  distanciasToggleText: { fontSize: 13, color: colors.actionBlue, fontWeight: '600' },
  modalidadesRow: { flexDirection: 'row', gap: 12, marginBottom: 10 },
  modalidadCard: { flex: 1, backgroundColor: colors.surfaceSoft, borderRadius: 14, padding: 16, alignItems: 'center' },
  modalidadEmoji: { fontSize: 28, marginBottom: 6 },
  modalidadLabel: { fontSize: 13, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  modalidadKm: { fontSize: 22, fontWeight: 'bold', color: colors.brandOrange },
  historiaCard: { backgroundColor: colors.surfaceSoft, borderRadius: 16, padding: 20 },
  historiaTexto: { fontSize: 14, color: colors.textSoft, lineHeight: 24 },
  pasoRow: { flexDirection: 'row', gap: 14, marginBottom: 16, alignItems: 'flex-start' },
  pasoEmoji: { fontSize: 16, color: colors.brandOrangeSoft, fontWeight: '800', width: 24 },
  pasoInfo: { flex: 1 },
  pasoTitulo: { fontSize: 15, fontWeight: 'bold', color: colors.text, marginBottom: 2 },
  pasoDesc: { fontSize: 13, color: colors.textSoft, lineHeight: 20 },
  galeriaImg: { width: 200, height: 140, borderRadius: 14, marginRight: 10 },
  testimonioCard: { backgroundColor: colors.surfaceSoft, borderRadius: 16, padding: 18, marginBottom: 12 },
  testimonioTexto: { fontSize: 13, color: colors.textSoft, lineHeight: 20, marginBottom: 10, fontStyle: 'italic' },
  testimonioNombre: { fontSize: 13, fontWeight: 'bold', color: colors.text },
  ctaWrapper: { marginTop: 32, paddingHorizontal: 24, alignItems: 'center' },
  ctaPrecio: { fontSize: 14, color: colors.textSoft, marginBottom: 4 },
  ctaPrecioArs: { fontSize: 13, color: colors.brandOrange, marginBottom: 14, fontWeight: 'bold' },
  ctaBtn: { backgroundColor: colors.brandOrange, paddingVertical: 16, borderRadius: 14, width: '100%', alignItems: 'center', marginBottom: 12 },
  ctaBtnText: { color: colors.text, fontWeight: 'bold', fontSize: 17 },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ctaSubtexto: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  faqLinkBtn: { marginHorizontal: 24, marginTop: 28, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.actionBlue, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  faqLinkText: { color: colors.actionBlue, fontWeight: 'bold', fontSize: 13 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalCard: { backgroundColor: colors.surfaceSoft, borderRadius: 24, padding: 28, width: '100%', maxHeight: '85%', borderWidth: 1, borderColor: colors.brandOrange },
  modalTitulo: { fontSize: 22, fontWeight: 'bold', color: colors.text },
  faqItem: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft, paddingVertical: 14 },
  faqHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  faqPregunta: { fontSize: 14, fontWeight: 'bold', color: colors.text, flex: 1, paddingRight: 12 },
  faqChevron: { color: colors.textMuted, fontSize: 12 },
  faqRespuesta: { fontSize: 13, color: colors.textSoft, lineHeight: 20, marginTop: 10 },
});
