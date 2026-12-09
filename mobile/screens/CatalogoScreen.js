import KorvaSheet from '../components/KorvaSheet';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, ActivityIndicator, Modal, Image, Linking, Alert } from 'react-native';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../supabase';
const { enviarAccionDesafio } = require('../services/accionesDesafioSeguras.cjs');
import DetalleScreen from './DetalleScreen';
import { Ionicons } from '@expo/vector-icons';
import { ESTANDAR, distanciaDeVersion, modalidadLegacy } from '../utils/versionDesafio';
import { precioReferencia } from '../utils/precioCatalogo';
import { colors } from '../theme/korvaTheme';
import IslandiaInvitacion from '../components/IslandiaInvitacion';
import useRutaLibre from '../services/useRutaLibre';
import { useTourScroll, useTourTarget } from '../components/tour/Tour';
import { useI18n } from '../i18n/I18nContext';
import { localizedChallengeDescription } from '../i18n/challengeCopy';
const BACKEND_URL = 'https://korva-app-production.up.railway.app';

export default function CatalogoScreen() {
  const { t, language } = useI18n();
  // Islandia, la ruta gratuita, fija arriba del catálogo para quien no la empezó.
  const { estado: rutaLibre } = useRutaLibre();
  const navigation = useNavigation();
  const scrollRef = useRef(null);
  const alDesplazarTour = useTourScroll('Catalogo', scrollRef);
  const refTourDesafio = useTourTarget('catalogo-desafio');
  const refTourTienda = useTourTarget('catalogo-tienda');
  const [challenges, setChallenges] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [challengeSeleccionado, setChallengeSeleccionado] = useState(null);
  const [detalleVisible, setDetalleVisible] = useState(false);
  const [modalTienda, setModalTienda] = useState(false);
  const [abriendoTienda, setAbriendoTienda] = useState(false);
  const tiendaPendiente = useRef(false);
  const [misDesafios, setMisDesafios] = useState([]);

  useFocusEffect(useCallback(() => {
    let vigente = true;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!vigente) return;
      setMisDesafios([]);
      if (!session?.user?.id) return;
      const { data } = await supabase.from('user_challenges').select('challenge_id, status')
        .eq('user_id', session.user.id).in('status', ['active', 'completed', 'shipped', 'cargado', 'pending']);
      if (vigente) setMisDesafios(data || []);
    }).catch(() => {});
    return () => { vigente = false; };
  }, []));

  const cargarChallenges = async () => {
    setCargando(true);
    setError(false);
    try {
      const res = await fetch(`${BACKEND_URL}/challenges`);
      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) throw new Error(t('catalog.loadError'));
      setChallenges(data);
    } catch { setError(true); }
    finally { setCargando(false); }
  };
  useEffect(() => { cargarChallenges(); }, []);

  const abrirDetalle = (challenge) => { setChallengeSeleccionado(challenge); setDetalleVisible(true); };
  const prepararTienda = (challenge) => { setChallengeSeleccionado(challenge); setModalTienda(true); };
  const cerrarTienda = () => setModalTienda(false);

  // Conserva la preparación pendiente existente. Abrir la tienda no activa el reto.
  const irALaTienda = async (version = ESTANDAR) => {
    if (tiendaPendiente.current) return;
    tiendaPendiente.current = true;
    setAbriendoTienda(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const link = challengeSeleccionado?.link_shopify;
      if (!link || !/^https:\/\//i.test(link)) throw new Error(t('catalog.storeNotReady'));
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.id) {
        const res = await enviarAccionDesafio({ supabase, backendUrl: BACKEND_URL, userId: session.user.id, accion: 'inscribir', payload: { challenge_id: challengeSeleccionado.id, version, modalidad: modalidadLegacy(version) }, signal: controller.signal, usarRutasSeguras: process.env.EXPO_PUBLIC_KORVA_SECURE_WRITES === '1' });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(t('catalog.preparePurchaseError'));
      }
      await Linking.openURL(link);
      setModalTienda(false);
    } catch (error) { Alert.alert(t('catalog.storeOpenError'), error.name === 'AbortError' ? t('catalog.connectionTimeout') : error.message); }
    finally { clearTimeout(timeout); tiendaPendiente.current = false; setAbriendoTienda(false); }
  };

  const modalCompra = (
    <KorvaSheet visible={modalTienda} title={t('catalog.storeModalTitle')} onClose={cerrarTienda}>
      <Text style={styles.modalTitle}>{challengeSeleccionado?.title}</Text>
      <Text style={styles.modalCopy}>{t('catalog.virtualMedalInfo')}</Text>
      <Text style={styles.physicalNotice}>{t('catalog.physicalLanguageNotice')}</Text>
      <Text style={styles.modalCopy}>{t('catalog.sameEmailInfo')}</Text>
      <TouchableOpacity style={[styles.storeButton, { flex: 0, minHeight: 52 }]} onPress={() => irALaTienda()} disabled={abriendoTienda}>
        {abriendoTienda ? <ActivityIndicator color={colors.text} /> : <><Text style={styles.storeText}>{t('catalog.continueStore')}</Text><Ionicons name="open-outline" size={17} color={colors.text} /></>}
      </TouchableOpacity>
    </KorvaSheet>
  );

  if (detalleVisible && challengeSeleccionado) return (
    <>
      <DetalleScreen challenge={challengeSeleccionado} onVolver={() => setDetalleVisible(false)}
        onInscribir={() => prepararTienda(challengeSeleccionado)} />
      {modalCompra}
    </>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.container} onScroll={alDesplazarTour} scrollEventThrottle={64}>
        <Text style={styles.eyebrow}>{t('catalog.eyebrow')}</Text>
        <Text style={styles.title}>{t('catalog.title')}</Text>
        <Text style={styles.subtitle}>{t('catalog.subtitle')}</Text>
        {!rutaLibre.cargando && !!rutaLibre.datos && (
          <IslandiaInvitacion navigation={navigation} userId={rutaLibre.datos.userId} participacion={rutaLibre.datos.participacion} lugar="catalogo" />
        )}
        <View style={styles.purchaseNote}>
          <Ionicons name="medal-outline" size={20} color={colors.brandOrangeSoft} />
          <Text style={styles.noteText}>{t('catalog.medalPurchaseNote')}</Text>
        </View>
        <View style={styles.physicalNoticeRow} accessibilityRole="text">
          <Ionicons name="information-circle-outline" size={18} color={colors.actionBlue} />
          <Text style={styles.physicalNoticeCatalog}>{t('catalog.physicalLanguageNotice')}</Text>
        </View>
        {cargando ? <ActivityIndicator color={colors.actionBlue} style={{ marginVertical: 32 }} /> : error ? (
          <View style={styles.empty}><Text style={styles.noteText}>{t('catalog.loadError')}</Text><TouchableOpacity style={styles.detailButton} onPress={cargarChallenges}><Text style={styles.detailText}>{t('catalog.retry')}</Text></TouchableOpacity></View>
        ) : challenges.length === 0 ? <Text style={styles.noteText}>{t('catalog.empty')}</Text> : challenges.map((item, i) => {
          const inscripcion = misDesafios.find((uc) => uc.challenge_id === item.id);
          const precio = precioReferencia(item);
          return (
            <View key={item.id} style={styles.card} ref={i === 0 ? refTourDesafio : undefined} collapsable={false}>
              <TouchableOpacity onPress={() => abrirDetalle(item)} accessibilityRole="button" accessibilityLabel={`${t('catalog.exploreRoute')} ${item.title}`}>
                <View style={styles.imageWrapper}>
                  {item.medal_image_url ? <Image source={{ uri: item.medal_image_url }} style={styles.image} resizeMode="contain" /> : <View style={styles.imagePlaceholder}><Ionicons name="medal-outline" size={52} color={colors.textMuted} /></View>}
                  {inscripcion && <View style={styles.badge}><Ionicons name={inscripcion.status === 'pending' ? 'time-outline' : 'checkmark-circle-outline'} size={14} color={colors.brandOrangeSoft} /><Text style={styles.badgeText}>{inscripcion.status === 'pending' ? t('catalog.pendingPurchase') : t('catalog.inYourChallenges')}</Text></View>}
                  {!inscripcion && item.oferta_texto && <View style={styles.badge}><Text style={styles.badgeText}>{item.oferta_texto}</Text></View>}
                </View>
              </TouchableOpacity>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.description} numberOfLines={2}>{localizedChallengeDescription(item, language)}</Text>
                <View style={styles.versions}>{distanciaDeVersion(item, ESTANDAR) > 0 && <Text style={styles.version}>{distanciaDeVersion(item, ESTANDAR)} km · {t('catalog.atYourPace')}</Text>}</View>
                <View style={styles.priceRow}><Text style={styles.price}>{precio ? `${t('catalog.referencePrice')} · ${precio}` : t('catalog.checkStorePrice')}</Text><Ionicons name="bag-outline" size={16} color={colors.textMuted} /></View>
                <View style={styles.buttons}>
                  <TouchableOpacity style={styles.detailButton} onPress={() => abrirDetalle(item)}><Text style={styles.detailText}>{t('catalog.exploreRoute')}</Text></TouchableOpacity>
                  <TouchableOpacity style={styles.storeButton} onPress={() => prepararTienda(item)} ref={i === 0 ? refTourTienda : undefined} collapsable={false}><Text style={styles.storeText}>{t('catalog.viewStore')}</Text><Ionicons name="open-outline" size={15} color={colors.text} /></TouchableOpacity>
                </View>
              </View>
            </View>
          );
        })}
        <Text style={styles.footer}>{t('catalog.footer')}</Text>
      </ScrollView>
      {modalCompra}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex:1,backgroundColor:colors.background }, container:{padding:24,paddingTop:16,paddingBottom:40},
  eyebrow:{color:colors.brandOrangeSoft,fontSize:9,letterSpacing:2,fontWeight:'800',marginBottom:8}, title:{color:colors.text,fontSize:28,fontWeight:'900'}, subtitle:{color:colors.textSoft,fontSize:13,lineHeight:20,marginTop:6,marginBottom:18},
  purchaseNote:{flexDirection:'row',alignItems:'center',gap:10,marginBottom:10}, noteText:{color:colors.textMuted,fontSize:12,lineHeight:19,flexShrink:1},
  physicalNoticeRow:{flexDirection:'row',alignItems:'flex-start',gap:8,backgroundColor:colors.surfaceSoft,borderRadius:12,borderWidth:1,borderColor:colors.borderSoft,padding:12,marginBottom:22},physicalNoticeCatalog:{flex:1,color:colors.textSoft,fontSize:11,lineHeight:17},physicalNotice:{color:colors.textSoft,fontSize:12,lineHeight:18,backgroundColor:colors.backgroundDeep,borderRadius:10,padding:12,marginBottom:16},
  card:{backgroundColor:colors.surfaceSoft,borderWidth:1,borderColor:colors.borderSoft,borderRadius:24,overflow:'hidden',marginBottom:24}, imageWrapper:{position:'relative'},image:{height:220,width:'100%',backgroundColor:'#f5f5f5'},imagePlaceholder:{height:180,alignItems:'center',justifyContent:'center'},
  badge:{position:'absolute',top:12,left:12,right:12,alignSelf:'flex-start',flexDirection:'row',gap:6,alignItems:'center',padding:8,borderRadius:12,backgroundColor:colors.backgroundDeep},badgeText:{color:colors.textSoft,fontSize:11,fontWeight:'700',flexShrink:1},
  cardBody:{padding:18},cardTitle:{color:colors.text,fontSize:22,fontWeight:'800',marginBottom:6},description:{color:colors.textSoft,fontSize:12,lineHeight:19,marginBottom:14},versions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:16},version:{backgroundColor:colors.backgroundDeep,paddingHorizontal:10,paddingVertical:8,borderRadius:10,color:colors.textSoft,fontSize:11},
  priceRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:14},price:{color:colors.textMuted,fontSize:12,flexShrink:1},buttons:{flexDirection:'row',gap:8},detailButton:{flex:1,minHeight:48,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:colors.borderStrong,borderRadius:14,padding:10},detailText:{color:colors.textSoft,fontSize:12,fontWeight:'700'},
  storeButton:{flex:1,minHeight:48,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,backgroundColor:colors.brandOrange,borderRadius:14,padding:10},storeText:{color:colors.text,fontSize:12,fontWeight:'800',flexShrink:1,textAlign:'center'},
  footer:{color:colors.textMuted,fontSize:11,lineHeight:18,textAlign:'center'},empty:{padding:20,alignItems:'center',gap:16},
  modalOverlay:{flex:1,backgroundColor:'rgba(0,0,0,0.7)',justifyContent:'center',padding:24},modalCard:{backgroundColor:colors.surfaceSoft,borderRadius:24,padding:24},modalHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},close:{width:44,height:44,alignItems:'center',justifyContent:'center'},modalTitle:{color:colors.text,fontSize:22,fontWeight:'800',marginBottom:12},modalCopy:{color:colors.textSoft,fontSize:13,lineHeight:21,marginBottom:16},modalFootnote:{color:colors.textMuted,fontSize:11,lineHeight:18,marginTop:16},
});
