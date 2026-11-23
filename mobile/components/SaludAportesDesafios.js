import { useEffect, useRef, useState } from 'react';
import { Alert, DeviceEventEmitter, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { consultarAportesHealth } from '../services/health/aportesDesafios';
import { colors } from '../theme/korvaTheme';
import { localeForLanguage, useI18n } from '../i18n/I18nContext';

export default function SaludAportesDesafios({ userId, conectado, abiertoInicial = false }) {
  const { t, language } = useI18n();
  const [abierto, setAbierto] = useState(false), [estado, setEstado] = useState(null);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  const vivo = useRef(true), bloqueado = useRef(false);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  // Desde la tarjeta del Home ("Elegir a qué desafíos suma Salud") se abre ya desplegado.
  useEffect(() => { if (abiertoInicial) { setAbierto(true); operar(cargar); } }, []);
  const cargar = async () => {
    const datos = await consultarAportesHealth(userId);
    if (vivo.current) setEstado(datos);
  };
  const operar = async (fn) => {
    if (bloqueado.current || !vivo.current) return;
    bloqueado.current = true; setOcupado(true); setError('');
    try { await fn(); } catch (e) { if (vivo.current) setError(e.message || t('health.tryAgain')); }
    finally { bloqueado.current = false; if (vivo.current) setOcupado(false); }
  };
  const elegir = (d) => {
    if (ocupado) return;
    if (!d.activo && !conectado) { Alert.alert(t('health.connectFirstTitle'), t('health.connectFirstBody')); return; }
    const habilitar = !d.activo;
    const texto = habilitar
      ? t('health.enableConfirmation')
      : t('health.disableConfirmation');
    Alert.alert((habilitar ? t('health.useHealthIn') : t('health.stopHealthFor')).replace('{challenge}', d.titulo), texto,
      [{ text: t('health.cancel'), style: 'cancel' }, { text: habilitar ? t('health.confirmContribution') : t('health.stopContributions'), onPress: () => operar(async () => {
        await consultarAportesHealth(userId, { id: d.id, tipo: d.tipo, activo: habilitar,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          version: estado.version, confirmo: true });
        await cargar();
        if (vivo.current) DeviceEventEmitter.emit('korva:movimiento-actualizado', { userId });
      }) }]);
  };
  return <View style={s.section}>
    <Text style={s.title}>{t('health.addDistanceToChallenges')}</Text>
    <Text style={s.copy}>{t('health.chooseChallengesCopy')}</Text>
    <TouchableOpacity accessibilityRole="button" disabled={ocupado} onPress={() => {
      setAbierto((v) => !v); if (!abierto) operar(cargar);
    }}><Text style={s.link}>{ocupado ? t('health.loading') : abierto ? t('health.closeSelection') : t('health.chooseChallenges')}</Text></TouchableOpacity>
    {abierto && <View style={s.list}>
      {!!error && <><Text style={s.copy}>{error}</Text><TouchableOpacity disabled={ocupado} onPress={() => operar(cargar)}><Text style={s.link}>{t('health.tryAgain')}</Text></TouchableOpacity></>}
      {estado?.disponible === false && <Text style={s.copy}>{t('health.optionUnavailable')}</Text>}
      {estado?.disponible && estado.desafios.length === 0 && <Text style={s.copy}>{t('health.noChallenges')}</Text>}
      {estado?.disponible && estado.desafios.map((d) => <View key={`${d.tipo}:${d.id}`} style={s.row}>
        <View style={s.info}><Text style={s.title}>{d.titulo}</Text>
          <Text style={s.copy}>{d.activo ? t('health.activeSince').replace('{date}', new Date(d.desde).toLocaleDateString(localeForLanguage(language))) + (d.pausado ? ` · ${t('health.challengePaused')}` : '') : t('health.notAddingToChallenge')}</Text>
        </View>
        <TouchableOpacity accessibilityRole="button" disabled={ocupado} onPress={() => elegir(d)}><Text style={s.link}>{d.activo ? t('health.deactivate') : t('health.activate')}</Text></TouchableOpacity>
      </View>)}
      {estado?.disponible && <Text style={s.copy}>{t('health.startsNextDay')}</Text>}
    </View>}
  </View>;
}
const s = StyleSheet.create({ section: { borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: 15, gap: 8 },
  title: { color: colors.text, fontSize: 13, fontWeight: '700' }, copy: { color: colors.textSoft, fontSize: 12, lineHeight: 19 },
  link: { color: colors.actionBlue, fontSize: 12, fontWeight: '700', paddingVertical: 10 }, list: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: colors.borderSoft, paddingVertical: 8 }, info: { flex: 1 } });
