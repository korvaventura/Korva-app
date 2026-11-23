import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase';
import { useFocusEffect } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import { estadoGarmin, iniciarGarmin, desconectarGarmin, GARMIN_RETURN_URL } from '../services/garminApi';
import { colors, radius, spacing } from '../theme/korvaTheme';
import { useTourDato } from './tour/Tour';
import { useI18n } from '../i18n/I18nContext';

const { filaGarmin, filaStrava, mensajeGarmin, resultadoDeUrl, urlAutorizacionValida, CLAVE_AVISO_BETA, debeMostrarAvisoBeta, urlWhatsappSoporte, urlMailSoporte } = require('../services/conexionesCore');

// Perfil → Conexiones: Strava y Garmin con la misma fila.
// Strava funciona como siempre (sus acciones vienen de PerfilScreen).
// Garmin aparece solo si el servidor la habilita para esta cuenta, y por ahora
// solo vincula la cuenta: no se muestra "sincronizando" ni se prometen km.
export default function ConexionesSection({ stravaConectado, onConectarStrava, onReconectarStrava, onDesconectarStrava, onComoFuncionaStrava, tourRef }) {
  const { t, language } = useI18n();
  const [garmin, setGarmin] = useState(null);
  const [conectandoGarmin, setConectandoGarmin] = useState(false);
  const pidiendo = useRef(false);
  const [avisoBeta, setAvisoBeta] = useState(false);

  useFocusEffect(useCallback(() => {
    let vivo = true;
    const refrescar = () => estadoGarmin().then((d) => { if (vivo) setGarmin(d); });
    refrescar();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refrescar(); });
    return () => { vivo = false; sub.remove(); };
  }, []));

  const conectarGarmin = async () => {
    if (pidiendo.current) return;
    pidiendo.current = true;
    setConectandoGarmin(true);
    try {
      const { authorization_url: url } = await iniciarGarmin();
      if (!urlAutorizacionValida(url)) throw new Error(t('connections.garminConnectError'));
      const r = await WebBrowser.openAuthSessionAsync(url, GARMIN_RETURN_URL);
      // Lo que vale es lo que dice el servidor, no el link de regreso.
      const actual = await estadoGarmin();
      setGarmin(actual);
      // Si ya suma km, en vez del cartel aparece el aviso de bienvenida (una sola vez).
      const m = actual.connected === true && actual.activities_enabled === true ? null
        : mensajeGarmin({ conectado: actual.connected === true, tipo: r?.type, resultado: r?.type === 'success' ? resultadoDeUrl(r.url) : null });
      if (m) {
        if (language === 'en') {
          const result = r?.type === 'success' ? resultadoDeUrl(r.url) : null;
          const bodyKey = actual.connected ? 'connections.garminLinkedCopy' : ({ permission_required: 'connections.garminPermission', account_in_use: 'connections.garminInUse', invalid_state: 'connections.garminExpired', unavailable: 'connections.garminUnavailable' })[result] || 'connections.garminFailed';
          Alert.alert(actual.connected ? t('connections.garminLinkedTitle') : t('connections.title'), t(bodyKey));
        } else Alert.alert(m.titulo, m.texto);
      }
      else mostrarAvisoBetaSiCorresponde(filaGarmin(actual));
    } catch (e) {
      Alert.alert(language === 'en' ? t('connections.title') : 'Conectar Garmin', e.status === 409
        ? t('connections.garminBusy')
        : e.message || t('connections.tryAgain'));
    } finally {
      pidiendo.current = false;
      setConectandoGarmin(false);
    }
  };

  const confirmarDesconectarGarmin = () => {
    Alert.alert(t('connections.disconnectGarminTitle'), t('connections.disconnectGarminCopy'), [
      { text: t('health.cancel'), style: 'cancel' },
      { text: t('connections.disconnect'), style: 'destructive', onPress: async () => {
        if (pidiendo.current) return;
        pidiendo.current = true; setConectandoGarmin(true);
        let error = null;
        try { await desconectarGarmin(); } catch (e) { error = e; }
        try { setGarmin(await estadoGarmin()); } catch { /* se refresca al volver */ }
        pidiendo.current = false; setConectandoGarmin(false);
        if (language === 'en') Alert.alert(error ? t('connections.disconnectGarminTitle') : t('connections.garminDisconnectedTitle'), error ? error.status === 409 ? t('connections.garminDisconnectBusy') : t('connections.garminDisconnectFailed') : t('connections.garminDisconnectedCopy'));
        else {
          const m = require('../services/conexionesCore').mensajeDesconectarGarmin(error);
          Alert.alert(m.titulo, m.texto);
        }
      } },
    ]);
  };

  const fStrava = filaStrava(stravaConectado);
  const fGarmin = filaGarmin(garmin);
  // El tour nombra a Garmin solo si a esta persona le aparece.
  useTourDato('garmin', !!fGarmin);

  // Garmin en beta: el aviso sale una sola vez, justo después de conectar
  // (nunca solo al abrir Perfil, para que no aparezca de la nada ni en el tour).
  const mostrarAvisoBetaSiCorresponde = async (fila) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const visto = await AsyncStorage.getItem(CLAVE_AVISO_BETA(session?.user?.id));
      if (debeMostrarAvisoBeta(fila, !!visto)) setAvisoBeta(true);
    } catch { /* sin aviso, la app sigue normal */ }
  };
  const cerrarAvisoBeta = async () => {
    setAvisoBeta(false);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      await AsyncStorage.setItem(CLAVE_AVISO_BETA(session?.user?.id), '1');
    } catch { /* se vuelve a mostrar la próxima vez */ }
  };
  const avisarProblema = () => {
    const texto = language === 'en' ? 'Hi Korva, something seems wrong with Garmin: ' : 'Hola Korva, vi algo raro con Garmin: ';
    const asunto = language === 'en' ? 'Garmin in Korva' : 'Garmin en Korva';
    Linking.openURL(urlWhatsappSoporte(texto)).catch(() => Linking.openURL(urlMailSoporte(asunto)).catch(() => {}));
  };
  const stravaTitle = t(stravaConectado ? 'connections.stravaConnected' : 'connections.stravaDisconnected');
  const stravaCopy = t(stravaConectado ? 'connections.stravaConnectedCopy' : 'connections.stravaDisconnectedCopy');
  const garminStatusKey = { vinculada: 'connections.garminLinked', sin_conectar: 'connections.garminNotConnected', sincroniza: 'connections.garminConnected' }[fGarmin?.estado];
  const garminCopyKey = fGarmin?.estado === 'sin_conectar' ? 'connections.garminNotConnectedCopy'
    : fGarmin?.estado === 'sincroniza' ? 'connections.garminConnectedCopy'
      : garmin?.available === false ? 'connections.garminLinkedPaused' : 'connections.garminNotCountingCopy';

  return (
    <View style={s.seccion} ref={tourRef} collapsable={false}>
      <Text style={s.titulo}>{t('connections.title')}</Text>
      <Text style={s.sub}>{t('connections.subtitle')}</Text>
      <View style={s.tarjeta}>
        <View style={s.fila}>
          <View style={[s.icono, { backgroundColor: '#2A1A12' }]}><Text style={[s.iconoTexto, { color: '#FC4C02' }]}>S</Text></View>
          <View style={s.info}>
            <Text style={s.nombre}>Strava</Text>
            <Text style={[s.estado, fStrava.estado === 'sincroniza' && s.estadoOk]}>{stravaTitle}</Text>
            <Text style={s.detalle}>{stravaCopy}</Text>
          </View>
          {stravaConectado ? (
            <View style={s.acciones}>
              <TouchableOpacity onPress={onReconectarStrava} hitSlop={6}><Text style={s.link}>{t('connections.reconnect')}</Text></TouchableOpacity>
              <TouchableOpacity onPress={onDesconectarStrava} hitSlop={6}><Text style={s.linkPeligro}>{t('connections.disconnect')}</Text></TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={s.boton} onPress={onConectarStrava} accessibilityRole="button"><Text style={s.botonTexto}>{t('connections.connect')}</Text></TouchableOpacity>
          )}
        </View>

        {fGarmin && (
          <View style={[s.fila, s.filaBorde]}>
            <View style={[s.icono, { backgroundColor: '#11222F' }]}><Text style={[s.iconoTexto, { color: '#7FD1FF' }]}>G</Text></View>
            <View style={s.info}>
              <View style={s.nombreFila}>
                <Text style={s.nombre}>Garmin</Text>
                <Text style={s.prueba}>BETA</Text>
              </View>
              <Text style={[s.estado, fGarmin.estado !== 'sin_conectar' && s.estadoOk]}>{t(garminStatusKey)}</Text>
              <Text style={s.detalle}>{t(garminCopyKey)}</Text>
            </View>
            {fGarmin.accion === 'desconectar' && (
              <TouchableOpacity onPress={confirmarDesconectarGarmin} disabled={conectandoGarmin} hitSlop={6}>
                {conectandoGarmin ? <ActivityIndicator color={colors.textMuted} size="small" /> : <Text style={s.linkPeligro}>{t('connections.disconnect')}</Text>}
              </TouchableOpacity>
            )}
            {fGarmin.accion === 'conectar' && (
              <TouchableOpacity style={s.boton} onPress={conectarGarmin} disabled={conectandoGarmin} accessibilityRole="button">
                {conectandoGarmin ? <ActivityIndicator color={colors.text} size="small" /> : <Text style={s.botonTexto}>{t('connections.connect')}</Text>}
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
      {fGarmin && fGarmin.estado !== 'sin_conectar' && (
        <TouchableOpacity onPress={avisarProblema} style={s.ayuda}><Text style={s.ayudaTexto}>{t('connections.garminHelp')}</Text></TouchableOpacity>
      )}
      <Modal visible={avisoBeta} transparent animationType="fade" onRequestClose={cerrarAvisoBeta}>
        <View style={s.velo}>
          <View style={s.aviso}>
            <Text style={s.avisoTitulo}>{t('connections.betaTitle')}</Text>
            <Text style={s.avisoTexto}>{t('connections.betaCopy')}</Text>
            <TouchableOpacity style={s.avisoBoton} onPress={cerrarAvisoBeta} accessibilityRole="button">
              <Text style={s.avisoBotonTexto}>{t('connections.gotIt')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {stravaConectado && (
        <TouchableOpacity onPress={onComoFuncionaStrava} style={s.ayuda}><Text style={s.ayudaTexto}>{t('connections.stravaHelp')}</Text></TouchableOpacity>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  seccion: { width: '100%', paddingHorizontal: 24, marginBottom: 24 },
  titulo: { fontSize: 17, fontWeight: '900', color: colors.text },
  sub: { fontSize: 12, color: colors.textMuted, marginTop: 4, marginBottom: spacing.md },
  tarjeta: { backgroundColor: colors.surfaceSoft, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSoft, paddingHorizontal: spacing.lg },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  filaBorde: { borderTopWidth: 1, borderColor: colors.borderSoft },
  icono: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconoTexto: { fontSize: 15, fontWeight: '900' },
  info: { flex: 1 },
  nombreFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nombre: { color: colors.text, fontSize: 15, fontWeight: '800' },
  prueba: { color: colors.textMuted, fontSize: 8, fontWeight: '900', letterSpacing: 1.2, borderWidth: 1, borderColor: colors.borderSoft, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  estado: { color: colors.textSoft, fontSize: 12, fontWeight: '700', marginTop: 2 },
  estadoOk: { color: '#5DCAA5' },
  detalle: { color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 2 },
  acciones: { alignItems: 'flex-end', gap: 8 },
  link: { color: colors.actionBlue, fontSize: 12, fontWeight: '700' },
  linkPeligro: { color: colors.danger, fontSize: 12 },
  boton: { minWidth: 86, minHeight: 36, borderRadius: 10, backgroundColor: colors.brandOrange, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  botonTexto: { color: colors.text, fontSize: 12, fontWeight: '800' },
  ayuda: { paddingVertical: 10 },
  velo: { flex: 1, backgroundColor: 'rgba(2,8,15,0.7)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  aviso: { width: '100%', maxWidth: 380, backgroundColor: colors.surface, borderRadius: 20, padding: 22, borderWidth: 1, borderColor: colors.borderSoft },
  avisoTitulo: { color: colors.text, fontSize: 18, fontWeight: '900' },
  avisoTexto: { color: colors.textSoft, fontSize: 14, lineHeight: 21, marginTop: 10 },
  avisoBoton: { marginTop: 18, minHeight: 46, borderRadius: 12, backgroundColor: colors.brandOrange, alignItems: 'center', justifyContent: 'center' },
  avisoBotonTexto: { color: colors.text, fontSize: 14, fontWeight: '800' },
  ayudaTexto: { color: colors.actionBlue, fontSize: 12, fontWeight: '700' },
});
