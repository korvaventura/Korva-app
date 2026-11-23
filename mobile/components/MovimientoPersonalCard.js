import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, radius, spacing } from '../theme/korvaTheme';
import SaludConfiguracion from './SaludConfiguracion';
import ObjetivoDiarioCard from './ObjetivoDiarioCard';
import { localeForLanguage, useI18n } from '../i18n/I18nContext';

export default function MovimientoPersonalCard({ estado, onActualizar, compacto = false, abrirAportes = false }) {
  const { t, language } = useI18n();
  const locale = localeForLanguage(language);
  const format = (n, decimales = 2) => n.toLocaleString(locale, { maximumFractionDigits: decimales });
  const estados = { esperando: t('movement.waiting'), cargando: t('movement.loading'), no_disponible: t('movement.unavailable'), sesion: t('movement.session'), error: t('movement.loadError') };
  const [detalleAbierto, setDetalleAbierto] = useState(false);
  const [desgloseAbierto, setDesgloseAbierto] = useState(false);
  const listo = estado.status === 'disponible';
  const r = listo ? estado.datos : null;
  const origenDistancia = !r || !Number.isFinite(r.hoy.km_health_adicional) ? 'Distancia de hoy'
    : r.hoy.km_health_adicional > 0 ? (r.hoy.km_actividades > 0 ? 'Actividades + Salud' : 'De Salud')
    : 'De tus actividades';
  if (compacto) return (
    <View style={styles.summaryGroup}>
      <TouchableOpacity style={styles.summary} activeOpacity={0.85} onPress={() => setDetalleAbierto(true)}
        accessibilityRole="button" accessibilityLabel={t('movement.viewTodayWeek')}>
        <View style={styles.summaryHeader}>
          <Text style={styles.eyebrow}>{t('movement.summaryLabel')}</Text>
          <Ionicons name="chevron-forward" size={17} color={colors.textSoft} />
        </View>
        {listo ? (
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <Text style={styles.summaryValue}>{format(r.hoy.km_movimiento)}<Text style={styles.summaryUnit}> km</Text></Text>
              <Text style={styles.label}>{origenDistancia}</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.summaryValue}>{r.hoy.pasos === null ? '—' : format(r.hoy.pasos, 0)}</Text>
              <Text style={styles.label}>{t('movement.fromHealth')}</Text>
            </View>
          </View>
        ) : <Text style={styles.note}>{estados[estado.status] || estados.error}</Text>}
        <Text style={styles.summaryLink}>{t('movement.detailHealth')}</Text>
      </TouchableOpacity>
      <Modal visible={detalleAbierto} animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal
        onRequestClose={() => setDetalleAbierto(false)} onDismiss={() => setDetalleAbierto(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.sheet} edges={['top', 'bottom']}>
            <View style={styles.sheetHeader}>
              <Text style={styles.title}>{t('movement.yourMovement')}</Text>
              <TouchableOpacity style={styles.close} onPress={() => setDetalleAbierto(false)}
                accessibilityRole="button" accessibilityLabel={t('movement.close')}>
                <Ionicons name="close" size={24} color={colors.textSoft} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.sheetContent}>
              <MovimientoPersonalCard estado={estado} onActualizar={onActualizar} />
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
  return (
    <View style={[styles.card, !listo && styles.cardCompact]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>{t('movement.summaryLabel').replace(' · TODAY', '').replace(' · HOY', '')}</Text>
          <Text style={styles.title}>{t('movement.today')}</Text>
        </View>
        {!listo && <TouchableOpacity onPress={onActualizar} disabled={estado.status === 'cargando'} accessibilityRole="button" accessibilityLabel={t('movement.update')} hitSlop={10}>
          <Text style={styles.refresh}>{estado.status === 'no_disponible' ? t('movement.ask') : t('movement.retry')}</Text>
        </TouchableOpacity>}
      </View>
      {!listo ? (
        <View style={styles.state}>
          {(estado.status === 'cargando' || estado.status === 'esperando') && <ActivityIndicator color={colors.actionBlue} />}
          <Text style={styles.note}>{estados[estado.status] || estados.error}</Text>
        </View>
      ) : (
        <>
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <Text style={styles.value}>{r.hoy.pasos === null ? '—' : format(r.hoy.pasos, 0)}</Text>
              <Text style={styles.label}>{t('movement.stepsHealth')}</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.value}>{format(r.hoy.km_movimiento)}</Text>
              <Text style={styles.label}>{t('movement.distanceTravelled')}</Text>
            </View>
          </View>
          <Text style={styles.note}>{t('movement.stepsNotDistance')}</Text>
          {Number.isFinite(r.hoy.km_actividades) && Number.isFinite(r.hoy.km_health_adicional) && (
            <>
            <TouchableOpacity onPress={() => setDesgloseAbierto(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: desgloseAbierto }}>
              <Text style={styles.summaryLink}>{t(desgloseAbierto ? 'movement.hideBreakdown' : 'movement.showBreakdown')}</Text>
            </TouchableOpacity>
            {desgloseAbierto && <View style={styles.breakdown}>
              <View style={styles.breakdownRow}><Text style={styles.label}>{t('movement.loggedActivities')}</Text><Text style={styles.breakdownValue}>{format(r.hoy.km_actividades)} km</Text></View>
              <View style={styles.breakdownRow}><Text style={[styles.label,styles.breakdownLabel]}>{t('movement.healthWithoutDuplicates')}</Text><Text style={styles.breakdownValue}>+ {format(r.hoy.km_health_adicional)} km</Text></View>
              <Text style={styles.note}>{t('movement.healthOnlyAddsMissing')}</Text>
              {r.hoy.health_estado !== 'disponible' && <Text style={[styles.note,{marginTop:6}]}>{t('movement.noCompatibleHealth')}</Text>}
              {r.hoy.health_estado === 'disponible' && r.hoy.health_actualizado_at && Number.isFinite(Date.parse(r.hoy.health_actualizado_at)) && <Text style={[styles.note,{marginTop:6}]}>{t('movement.lastHealthRead').replace('{date}', new Date(r.hoy.health_actualizado_at).toLocaleString(locale,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}</Text>}
              <Text style={[styles.note,{marginTop:8}]}>{t('movement.activityHistory').replace('{distance}', format(r.historial.km_actividades))}</Text>
            </View>}
            </>
          )}
          {r.hoy.pasos === null && <Text style={styles.note}>{t('movement.noStepsToday')}</Text>}
          <View style={styles.week}>
            <View style={styles.weekHeader}>
              <Text style={styles.period}>{t('movement.thisWeek')}</Text>
              <Text style={styles.weekKm}>{format(r.semana.km_movimiento)} km</Text>
            </View>
            <View style={styles.days}>
              {r.semana.dias.map((d) => {
                const conMovimiento = d.km_movimiento > 0 || (d.pasos ?? 0) > 0;
                const dia = new Date(`${d.fecha}T12:00:00Z`).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' });
                return (
                  <View key={d.fecha} style={styles.day} accessibilityLabel={`${d.fecha}: ${format(d.km_movimiento)} kilómetros${d.pasos === null ? '' : `, ${format(d.pasos, 0)} pasos`}`}>
                    <Text style={styles.dayLabel}>{dia.toUpperCase()}</Text>
                    <View style={[styles.dayMark, conMovimiento && styles.dayMarkActive]} />
                  </View>
                );
              })}
            </View>
          </View>
        </>
      )}
      {estado.userId && <ObjetivoDiarioCard key={`objetivo-${estado.userId}`} userId={estado.userId} pasos={listo ? r.hoy.pasos : null} integrado />}
      <SaludConfiguracion key={`salud-${estado.userId}`} userId={estado.userId} abrirAportes={abrirAportes} />
    </View>
  );
}

const styles = StyleSheet.create({
  breakdown: { backgroundColor: colors.backgroundDeep, padding: spacing.md, borderRadius: radius.lg, marginTop: spacing.sm, marginBottom: spacing.md },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.sm },
  breakdownLabel: { flex: 1 },
  breakdownValue: { color: colors.textSoft, fontSize: 12, fontWeight: '700' },
  summaryGroup: { backgroundColor: colors.backgroundDeep, borderWidth: 1, borderColor: colors.borderSoft, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.lg },
  summary: { padding: 0 },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  summaryValue: { color: colors.text, fontSize: 25, fontWeight: '800' },
  summaryUnit: { color: colors.textSoft, fontSize: 13, fontWeight: '600' },
  summaryLink: { color: colors.actionBlue, fontSize: 11, fontWeight: '700', marginTop: spacing.sm },
  sheet: { flex: 1, backgroundColor: colors.backgroundDeep },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.surfaceSoft },
  sheetContent: { padding: spacing.lg },
  card: { backgroundColor: colors.surfaceSoft, borderColor: colors.border, borderWidth: 1, borderRadius: radius.xl, padding: spacing.xl, marginBottom: spacing.lg },
  cardCompact: { backgroundColor: colors.backgroundDeep, paddingVertical: spacing.lg, borderColor: colors.borderSoft },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg },
  eyebrow: { color: colors.textMuted, fontSize: 9, fontWeight: '800', letterSpacing: 1.5, marginBottom: spacing.xs },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  refresh: { color: colors.actionBlue, fontSize: 11, fontWeight: '700' },
  state: { gap: spacing.md, alignItems: 'flex-start', paddingVertical: spacing.sm },
  period: { color: colors.textSoft, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  metrics: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm, marginBottom: spacing.md },
  metric: { flex: 1 },
  value: { color: colors.text, fontSize: 32, fontWeight: '900', letterSpacing: -1 },
  label: { color: colors.textSoft, fontSize: 11, marginTop: spacing.xs },
  note: { color: colors.textMuted, fontSize: 11, lineHeight: 17 },
  week: { borderTopColor: colors.borderSoft, borderTopWidth: 1, paddingTop: spacing.lg, marginTop: spacing.md, marginBottom: spacing.lg },
  weekHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  weekKm: { color: colors.text, fontSize: 18, fontWeight: '800' },
  days: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.md },
  day: { flex: 1, alignItems: 'center', gap: spacing.sm },
  dayLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '700' },
  dayMark: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.borderSoft },
  dayMarkActive: { backgroundColor: colors.brandOrange },
});
