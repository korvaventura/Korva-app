import { StyleSheet, Text, View, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Image, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useState, useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../supabase';
import { colors } from '../theme/korvaTheme';
import useRutaLibre from '../services/useRutaLibre';
import { consultarRutaLibre } from '../services/rutasLibresApi';
import { TEXTO_ACEPTAR } from '../services/islandiaInvitacionCore';
import { useTourAccion, useTourTarget } from '../components/tour/Tour';
import { useI18n } from '../i18n/I18nContext';

const BACKEND_URL = 'https://korva-app-production.up.railway.app';

const getFecha = (diasAtras) => {
  const d = new Date();
  d.setDate(d.getDate() - diasAtras);
  return d;
};

const formatearFecha = (date, language) => {
  return date.toLocaleDateString(language === 'en' ? 'en-US' : 'es-AR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
};

export default function RegistroManualScreen({ navigation }) {
  const { t, language } = useI18n();
  const [modoRegistro, setModoRegistro] = useState('gps');
  const refTourRegistrar = useTourTarget('registrar');
  useTourAccion('registrar-gps', () => setModoRegistro('gps'));
  useTourAccion('registrar-manual', () => setModoRegistro('manual'));
  const [detallesVisibles, setDetallesVisibles] = useState(false);
  const [descripcionActividad, setDescripcionActividad] = useState('');
  const [distancia, setDistancia] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [exito, setExito] = useState(false);
  const [userId, setUserId] = useState(null);
  const [diasAtras, setDiasAtras] = useState(0);
  const [desafios, setDesafios] = useState([]);
  const [desafiosVisibles, setDesafiosVisibles] = useState(false);
  const [estadoDesafios, setEstadoDesafios] = useState('cargando');
  const [cambiandoDesafio, setCambiandoDesafio] = useState(null);
  const generacion = useRef(0);
  const cambioPendiente = useRef(false);
  const activos = desafios.filter((reto) => !reto.pausado);
  // Islandia es una ruta libre (fuera de user_challenges): también se lista y se puede pausar acá.
  const { estado: rutaLibre, actualizar: actualizarRutaLibre } = useRutaLibre();
  const participacionLibre = userId && rutaLibre.datos?.userId === userId ? rutaLibre.datos.participacion : null;
  const islandia = participacionLibre && !participacionLibre.abandonado && participacionLibre.estado !== 'completada' ? participacionLibre : null;
  const totalDesafios = desafios.length + (islandia ? 1 : 0);
  const totalActivos = activos.length + (islandia && !islandia.pausado ? 1 : 0);
  // Invitar a Islandia a quien no la empezó (o la dejó). Se acepta acá mismo, sin salir de Registrar.
  const invitarIslandia = !!userId && rutaLibre.datos?.userId === userId && (!participacionLibre || participacionLibre.abandonado);
  const challengeId = activos[0]?.challenge_id || null;

  const [evidenciaUri, setEvidenciaUri] = useState(null);
  const [subiendoEvidencia, setSubiendoEvidencia] = useState(false);
  const [evidenciaUrl, setEvidenciaUrl] = useState(null);
  const [horas, setHoras] = useState('');
  const [minutos, setMinutos] = useState('');
  const [segundos, setSegundos] = useState('');

  const cargarDesafios = useCallback(async (usuario, turno) => {
    const { data, error } = await supabase
      .from('user_challenges')
      .select('id, challenge_id, pausado, challenges(title)')
      .eq('user_id', usuario)
      .eq('status', 'active')
      .order('started_at', { ascending: true });
    if (turno !== generacion.current) return;
    if (error) throw error;
    setDesafios(data || []);
    setEstadoDesafios('listo');
  }, []);

  const consultarDesafios = useCallback(async () => {
    const turno = ++generacion.current;
    setEstadoDesafios('cargando');
    setDesafios([]);
    setUserId(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (turno !== generacion.current) return;
      if (!session?.user?.id) {
        setEstadoDesafios('sesion');
        return;
      }
      setUserId(session.user.id);
      await cargarDesafios(session.user.id, turno);
    } catch {
      if (turno === generacion.current) setEstadoDesafios('error');
    }
  }, [cargarDesafios]);

  useFocusEffect(useCallback(() => {
    consultarDesafios();
    return () => { generacion.current += 1; };
  }, [consultarDesafios]));

  const cambiarPausaIslandia = async () => {
    if (cambioPendiente.current || cargando || !userId || !islandia) return;
    cambioPendiente.current = true;
    setCambiandoDesafio('islandia');
    try {
      await consultarRutaLibre({ userId, accion: islandia.pausado ? 'reanudar' : 'pausar' });
      await actualizarRutaLibre({ conservarDatos: true });
    } catch (error) {
      Alert.alert(language === 'en' ? 'Check Islandia' : 'Revisá Islandia', error?.message || (language === 'en' ? 'We couldn’t update the route. Please try again.' : 'No pudimos cambiar el estado de la ruta. Intentá nuevamente.'));
    } finally {
      cambioPendiente.current = false;
      setCambiandoDesafio(null);
    }
  };

  const empezarIslandia = () => Alert.alert(t('register.startIslandia'), language === 'en' ? t('register.islandiaTerms') : TEXTO_ACEPTAR, [
    { text: t('auth.cancel'), style: 'cancel' },
    { text: t('register.acceptAndStart'), onPress: async () => {
      if (cambioPendiente.current || !userId) return;
      cambioPendiente.current = true;
      setCambiandoDesafio('islandia');
      try {
        await consultarRutaLibre({ userId, accion: 'aceptar', body: { acepto: true, version: rutaLibre.datos?.ruta?.aceptacion_version } });
        await actualizarRutaLibre({ conservarDatos: true });
      } catch (error) {
        Alert.alert('Islandia', error?.message || (language === 'en' ? 'We couldn’t start the route. Please try again.' : 'No pudimos empezar la ruta. Intentá nuevamente.'));
      } finally {
        cambioPendiente.current = false;
        setCambiandoDesafio(null);
      }
    } },
  ]);

  const filaInvitacionIslandia = (
    <View style={[styles.challengeRow, styles.invitacionIslandia]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.challengeName}>Islandia · Ring Road</Text>
        <Text style={styles.challengeHint}>{t('register.islandiaHint')}</Text>
      </View>
      <TouchableOpacity style={styles.challengeAction} onPress={empezarIslandia} disabled={!!cambiandoDesafio || cargando}
        accessibilityRole="button" accessibilityLabel={t('register.startIslandia')}>
        {cambiandoDesafio === 'islandia' ? <ActivityIndicator size="small" color={colors.actionBlue} />
          : <Text style={styles.challengeActionText}>{t('register.startIslandia')} ›</Text>}
      </TouchableOpacity>
    </View>
  );

  const cambiarPausa = async (reto) => {
    if (cambioPendiente.current || cargando || !userId) return;
    const turno = generacion.current;
    cambioPendiente.current = true;
    setCambiandoDesafio(reto.id);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (turno !== generacion.current) return;
      if (session?.user?.id !== userId) throw new Error(t('register.sessionExpired'));
      const res = await fetch(`${BACKEND_URL}/challenges/${reto.pausado ? 'reanudar' : 'pausar'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ user_id: userId, challenge_id: reto.challenge_id }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (turno !== generacion.current) return;
      if (!res.ok || data.error) throw new Error(data.error || 'No se pudo cambiar el estado del desafío.');
      // Releer también permite retirar un reto que se completó al reanudarlo.
      setEstadoDesafios('cargando');
      await cargarDesafios(userId, turno);
    } catch (error) {
      if (turno === generacion.current) {
        setEstadoDesafios('error');
      Alert.alert(t('register.checkChallenges'), error.name === 'AbortError' ? t('register.challengeTimeout') : t('register.challengeUpdateError'));
      }
    } finally {
      clearTimeout(timeout);
      cambioPendiente.current = false;
      setCambiandoDesafio(null);
    }
  };

  const seleccionarEvidencia = async () => {
    try {
      const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permiso.granted) {
        Alert.alert(t('register.permissionRequired'), t('register.galleryPermission'));
        return;
      }
      const resultado = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.7,
      });
      if (resultado.canceled) return;
      setEvidenciaUri(resultado.assets[0].uri);
      setEvidenciaUrl(null); // resetear URL anterior
    } catch (error) {
      Alert.alert('Error', t('register.imageSelectError'));
    }
  };

  const sacarFoto = async () => {
    try {
      const permiso = await ImagePicker.requestCameraPermissionsAsync();
      if (!permiso.granted) {
        Alert.alert(t('register.permissionRequired'), t('register.cameraPermission'));
        return;
      }
      const resultado = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.7,
      });
      if (resultado.canceled) return;
      setEvidenciaUri(resultado.assets[0].uri);
      setEvidenciaUrl(null);
    } catch (error) {
      Alert.alert('Error', t('register.photoCaptureError'));
    }
  };

  const subirEvidencia = async (uri) => {
    setSubiendoEvidencia(true);
    try {
      // Convertir imagen a base64
      const response = await fetch(uri);
      const blob = await response.blob();
      const reader = new FileReader();
      const base64 = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      // Subir via backend (sin exponer keys en el cliente)
      const res = await fetch(`${BACKEND_URL}/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64,
          carpeta: 'evidencias',
          nombre: `evidencia_${userId}_${Date.now()}.jpg`,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      return data.url;
    } catch (error) {
      console.error('Error subiendo evidencia:', error);
      return null;
    } finally {
      setSubiendoEvidencia(false);
    }
  };

  const quitarEvidencia = () => {
    setEvidenciaUri(null);
    setEvidenciaUrl(null);
  };

  const registrar = async () => {
    if (cambioPendiente.current || estadoDesafios !== 'listo') return;
    if (!distancia || parseFloat(distancia) <= 0) {
      setMensaje('Ingresa una distancia valida');
      setExito(false);
      return;
    }
    if (!userId) {
      setMensaje('Error de sesion, intenta de nuevo');
      return;
    }
    guardarActividad();
  };

  const guardarActividad = async () => {
    setCargando(true);
    setMensaje('');
    setExito(false);
    try {
      // Subir evidencia si hay una seleccionada
      let urlEvidencia = evidenciaUrl;
      if (evidenciaUri && !evidenciaUrl) {
        urlEvidencia = await subirEvidencia(evidenciaUri);
      }

      const fechaActividad = getFecha(diasAtras);
      const h = parseInt(horas) || 0;
      const m = parseInt(minutos) || 0;
      const s = parseInt(segundos) || 0;
      const duracionSegundos = (h * 3600 + m * 60 + s) || null;

      const res = await fetch(`${BACKEND_URL}/actividades/manual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          challenge_id: challengeId,
          sport_type: descripcionActividad.trim() || 'manual',
          distance_km: parseFloat(distancia),
          recorded_at: fechaActividad.toISOString(),
          evidencia_url: urlEvidencia || null,
          duration_seconds: duracionSegundos,
        })
      });
      const data = await res.json();
      if (data.error) {
        setMensaje(data.error);
        setExito(false);
      } else {
        const actividadLabel = descripcionActividad.trim();
        const msgModo = challengeId
          ? `${distancia} km${actividadLabel ? ` de ${actividadLabel}` : ''} registrados!`
          : `${distancia} km guardados en modo libre 🏃`;
        setMensaje(msgModo);
        setExito(true);
        // El guardado puede completar un desafío: actualizar la lista sin
        // convertir un fallo de consulta en un fallo de registro.
        const turno = generacion.current;
        try {
          await cargarDesafios(userId, turno);
        } catch {
          if (turno === generacion.current) setEstadoDesafios('error');
        }
        setDistancia('');
        setDiasAtras(0);
        setEvidenciaUri(null);
        setEvidenciaUrl(null);
        setHoras('');
        setMinutos('');
        setSegundos('');
        setTimeout(() => { setMensaje(''); setExito(false); }, 3000);
        // Igual que con Korva GPS: la salida guardada abre la pantalla para compartirla.
        if (data.actividad?.id) {
          navigation.navigate('DetalleActividad', { actividad: data.actividad, userId, recienGuardada: true });
        }
      }
    } catch (error) {
      setMensaje('Error de conexion');
      setExito(false);
    } finally {
      setCargando(false);
    }
  };

  const opciones_fecha = [
    { label: language === 'en' ? 'Today' : 'Hoy', dias: 0 },
    { label: language === 'en' ? 'Yesterday' : 'Ayer', dias: 1 },
    ...[2, 3, 4, 5, 6, 7].map((dias) => ({ label: language === 'en' ? `${dias} days ago` : `Hace ${dias} días`, dias })),
  ];

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.titulo}>{t('register.title')}</Text>
      <Text style={styles.subtitulo}>{t('register.subtitle')}</Text>
      <View style={styles.modeRow} ref={refTourRegistrar} collapsable={false}>
        {[
          { id: 'gps', label: 'GPS', icon: 'navigate-outline' },
          { id: 'manual', label: 'Manual', icon: 'create-outline' },
        ].map((modo) => (
          <TouchableOpacity key={modo.id}
            style={[styles.modeButton, modoRegistro === modo.id && styles.modeButtonActive]}
            onPress={() => setModoRegistro(modo.id)}
            accessibilityRole="button" accessibilityState={{ selected: modoRegistro === modo.id }}>
            <Ionicons name={modo.icon} size={20} color={modoRegistro === modo.id ? colors.text : colors.textSoft} />
            <Text style={[styles.modeText, modoRegistro === modo.id && styles.modeTextActive]}>{modo.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {estadoDesafios === 'listo' && totalActivos === 0 && (
        <View style={styles.freeMode}>
          <Text style={styles.challengeTitle}>{t('register.freeMode')}</Text>
          <Text style={styles.challengeExplanation}>{totalDesafios > 0
            ? t('register.freePaused')
            : t('register.freeStart')}</Text>
          {invitarIslandia && (
            <>
              <Text style={[styles.challengeExplanation, { marginTop: 8 }]}>{t('register.islandiaInvitation')}</Text>
              {filaInvitacionIslandia}
            </>
          )}
          <TouchableOpacity style={styles.freeLink} onPress={() => navigation.navigate('Catalogo')} accessibilityRole="button">
            <Text style={styles.challengeActionText}>{t('register.exploreChallenges')}</Text>
            <Ionicons name="arrow-forward" size={15} color={colors.actionBlue} />
          </TouchableOpacity>
        </View>
      )}

      {modoRegistro === 'gps' ? (
        <View style={styles.gpsCard}>
          <Ionicons name="navigate-outline" size={32} color={colors.brandOrangeSoft} />
          <Text style={styles.gpsTitle}>{t('register.gpsTitle')}</Text>
          <Text style={styles.gpsCopy}>{t('register.gpsCopy')}</Text>
          <Text style={styles.gpsSports}>{t('register.gpsSports')}</Text>
          <Text style={styles.gpsExplanation}>{t('register.gpsExplanation')}</Text>
          <TouchableOpacity style={[styles.button, cambiandoDesafio && styles.buttonDisabled]}
            disabled={!!cambiandoDesafio} onPress={() => navigation.navigate('GpsTracker')}>
            <View style={styles.btnRow}>
              <Ionicons name="arrow-forward" size={18} color={colors.text} />
              <Text style={styles.buttonText}>{t('register.openGps')}</Text>
            </View>
          </TouchableOpacity>
          <Text style={styles.gpsFootnote}>{t('register.gpsFootnote')}</Text>
        </View>
      ) : (
        <>
      <Text style={styles.manualNote}>
        {t('register.manualNote')}
      </Text>

      <View style={styles.distanciaCard}>
        <Text style={styles.distanciaLabel}>{t('register.distance')}</Text>
        <View style={styles.distanciaRow}>
          <TextInput
            style={styles.distanciaInput}
            value={distancia}
            onChangeText={v => setDistancia(v.replace(',', '.'))}
            keyboardType="decimal-pad"
            placeholder="0.0"
            placeholderTextColor={colors.textMuted}
          />
          <Text style={styles.distanciaUnidad}>km</Text>
        </View>
      </View>

      <View style={styles.seccion}>
        <Text style={styles.seccionTitulo}>{t('register.date')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.fechaScroll}>
          {opciones_fecha.map((op) => (
            <TouchableOpacity
              key={op.dias}
              style={[styles.fechaBtn, diasAtras === op.dias && styles.fechaBtnActivo]}
              onPress={() => setDiasAtras(op.dias)}
            >
              <Text style={[styles.fechaBtnText, diasAtras === op.dias && styles.fechaBtnTextActivo]}>
                {op.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <Text style={styles.fechaSeleccionada}>
          {formatearFecha(getFecha(diasAtras), language)}
        </Text>
      </View>

      <TouchableOpacity style={styles.detailsToggle} onPress={() => setDetallesVisibles(!detallesVisibles)}
        accessibilityRole="button" accessibilityState={{ expanded: detallesVisibles }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.detailsTitle}>{detallesVisibles ? t('register.hideDetails') : t('register.addDetails')}</Text>
          <Text style={styles.detailsSubtitle}>{t('register.optionalDetails')}</Text>
        </View>
        <Ionicons name={detallesVisibles ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSoft} />
      </TouchableOpacity>
      {detallesVisibles && (
        <>
      <View style={{ marginBottom: 20 }}>
        <Text style={{ color: colors.textSoft, fontSize: 12, marginBottom: 8 }}>{t('register.activityQuestion')} <Text style={{ color: colors.textMuted }}>{t('register.optional')}</Text></Text>
        <TextInput
          style={{ backgroundColor: colors.surfaceSoft, borderRadius: 10, padding: 12, color: colors.text, fontSize: 14 }}
          value={descripcionActividad}
          onChangeText={setDescripcionActividad}
          placeholder={t('register.activityPlaceholder')}
          placeholderTextColor={colors.textMuted}
        />
      </View>

      {/* Sección de tiempo opcional */}
      <View style={styles.seccion}>
        <Text style={styles.seccionTitulo}>{t('register.duration')} <Text style={styles.opcional}>{t('register.optional')}</Text></Text>
        <Text style={styles.evidenciaSubtitulo}>{t('register.durationHint')}</Text>
        <View style={styles.tiempoRow}>
          <View style={styles.tiempoInputWrapper}>
            <TextInput
              style={styles.tiempoInput}
              value={horas}
              onChangeText={setHoras}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              maxLength={2}
            />
            <Text style={styles.tiempoUnidad}>{language === 'en' ? 'hr' : 'hs'}</Text>
          </View>
          <View style={styles.tiempoInputWrapper}>
            <TextInput
              style={styles.tiempoInput}
              value={minutos}
              onChangeText={setMinutos}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              maxLength={2}
            />
            <Text style={styles.tiempoUnidad}>min</Text>
          </View>
          <View style={styles.tiempoInputWrapper}>
            <TextInput
              style={styles.tiempoInput}
              value={segundos}
              onChangeText={setSegundos}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              maxLength={2}
            />
            <Text style={styles.tiempoUnidad}>seg</Text>
          </View>
        </View>
      </View>

      {/* Sección de evidencia */}
      <View style={styles.seccion}>
        <Text style={styles.seccionTitulo}>{t('register.evidence')} <Text style={styles.opcional}>{t('register.optional')}</Text></Text>
        <Text style={styles.evidenciaSubtitulo}>{t('register.evidenceHint')}</Text>

        {evidenciaUri ? (
          <View style={styles.evidenciaPreviewWrapper}>
            <Image source={{ uri: evidenciaUri }} style={styles.evidenciaPreview} resizeMode="cover" />
            {subiendoEvidencia && (
              <View style={styles.evidenciaOverlay}>
                <ActivityIndicator color="#FFFFFF" size="large" />
                <Text style={styles.evidenciaSubiendoText}>{t('register.uploading')}</Text>
              </View>
            )}
            <TouchableOpacity style={styles.evidenciaQuitarBtn} onPress={quitarEvidencia}>
              <Text style={styles.evidenciaQuitarText}>✕ {t('register.remove')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.evidenciaBotonesRow}>
            <TouchableOpacity style={styles.evidenciaBtn} onPress={seleccionarEvidencia}>
              <Ionicons name="image-outline" size={20} color={colors.actionBlue} />
              <Text style={styles.evidenciaBtnText}>{t('register.gallery')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.evidenciaBtn} onPress={sacarFoto}>
              <Ionicons name="camera-outline" size={20} color={colors.actionBlue} />
              <Text style={styles.evidenciaBtnText}>{t('register.camera')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

        </>
      )}

      {mensaje ? (
        <View style={[styles.mensajeBox, exito && styles.mensajeExito]}>
          <Text style={[styles.mensajeText, exito && styles.mensajeTextoExito]}>
            {exito ? '✅ ' : '⚠️ '}{mensaje}
          </Text>
        </View>
      ) : null}

      <TouchableOpacity
        style={[styles.button, (cargando || cambiandoDesafio || estadoDesafios !== 'listo') && styles.buttonDisabled]}
        onPress={registrar}
        disabled={cargando || !!cambiandoDesafio || estadoDesafios !== 'listo'}
      >
        {cargando ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <View style={styles.btnRow}>
            <Text style={styles.buttonText}>{t('register.save')}</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </View>
        )}
      </TouchableOpacity>

        </>
      )}

      <View style={styles.challengeSection}>
        <TouchableOpacity style={styles.challengeHeading} onPress={() => setDesafiosVisibles(!desafiosVisibles)}
          accessibilityRole="button" accessibilityState={{ expanded: desafiosVisibles }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.challengeTitle}>{t('register.myChallenges')}</Text>
            <Text style={styles.challengeHint}>
              {estadoDesafios === 'listo' ? (totalDesafios ? `${totalActivos} ${language === 'en' ? 'active' : 'activos'} · ${t('register.managePauses')}` : t('register.noActive'))
                : estadoDesafios === 'cargando' ? t('register.loadingChallenges') : t('register.challengesError')}
            </Text>
          </View>
          <Ionicons name={desafiosVisibles ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSoft} />
        </TouchableOpacity>
        {invitarIslandia && totalActivos > 0 && filaInvitacionIslandia}
        {(estadoDesafios === 'error' || estadoDesafios === 'sesion') && (
          <TouchableOpacity style={styles.retryChallenges} onPress={consultarDesafios} disabled={!!cambiandoDesafio}>
            <Text style={styles.challengeActionText}>{t('catalog.retry')}</Text>
          </TouchableOpacity>
        )}
        {desafiosVisibles && estadoDesafios === 'listo' && (
          <>
            {desafios.map((reto) => (
              <View key={reto.id} style={styles.challengeRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.challengeName}>{reto.challenges?.title || t('register.challengeFallback')}</Text>
                  <Text style={styles.challengeHint}>{reto.pausado ? t('register.paused') : t('register.active')}</Text>
                </View>
                <TouchableOpacity style={styles.challengeAction} onPress={() => cambiarPausa(reto)}
                  disabled={!!cambiandoDesafio || cargando} accessibilityRole="button"
                  accessibilityLabel={`${reto.pausado ? t('register.resume') : t('register.pause')} ${reto.challenges?.title || t('register.challengeFallback')}`}>
                  {cambiandoDesafio === reto.id ? <ActivityIndicator size="small" color={colors.actionBlue} />
                    : <Text style={[styles.challengeActionText, (cambiandoDesafio || cargando) && { opacity: 0.4 }]}>{reto.pausado ? t('register.resume') : t('register.pause')}</Text>}
                </TouchableOpacity>
              </View>
            ))}
            {!!islandia && (
              <View key="islandia-libre" style={styles.challengeRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.challengeName}>Islandia · Ring Road</Text>
                  <Text style={styles.challengeHint}>{islandia.pausado ? t('register.paused') : t('register.active')} · {t('register.freeMode').toLowerCase()}</Text>
                </View>
                <TouchableOpacity style={styles.challengeAction} onPress={cambiarPausaIslandia}
                  disabled={!!cambiandoDesafio || cargando} accessibilityRole="button"
                  accessibilityLabel={`${islandia.pausado ? t('register.resume') : t('register.pause')} Islandia`}>
                  {cambiandoDesafio === 'islandia' ? <ActivityIndicator size="small" color={colors.actionBlue} />
                    : <Text style={[styles.challengeActionText, (cambiandoDesafio || cargando) && { opacity: 0.4 }]}>{islandia.pausado ? t('register.resume') : t('register.pause')}</Text>}
                </TouchableOpacity>
              </View>
            )}
            {totalDesafios > 0 && <Text style={styles.challengeExplanation}>{t('register.oneAtATime')}</Text>}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  freeMode: { padding: 16, borderRadius: 16, backgroundColor: colors.surfaceSoft, marginBottom: 20 },
  freeLink: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, marginTop: 6 },
  challengeSection: { marginTop: 24, borderTopWidth: 1, borderColor: colors.borderSoft },
  challengeHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, minHeight: 60 },
  challengeTitle: { color: colors.textSoft, fontSize: 14, fontWeight: '700' },
  challengeHint: { color: colors.textMuted, fontSize: 11, lineHeight: 17, marginTop: 4 },
  invitacionIslandia: { borderTopWidth: 0, paddingTop: 4 },
  challengeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  challengeName: { color: colors.text, fontSize: 13, fontWeight: '600' },
  challengeAction: { minWidth: 82, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  challengeActionText: { color: colors.actionBlue, fontSize: 12, fontWeight: '700' },
  challengeExplanation: { color: colors.textMuted, fontSize: 11, lineHeight: 18, marginTop: 12 },
  retryChallenges: { alignSelf: 'flex-start', paddingVertical: 12, minHeight: 44 },
  scroll: { flex: 1, backgroundColor: colors.background },
  container: { padding: 24, paddingTop: 60, paddingBottom: 40 },
  titulo: { fontSize: 28, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  subtitulo: { fontSize: 13, color: colors.textSoft, marginBottom: 18 },
  modeRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  modeButton: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surfaceSoft },
  modeButtonActive: { borderColor: colors.brandOrange, backgroundColor: colors.surfaceRaised },
  modeText: { color: colors.textSoft, fontSize: 16, fontWeight: '800' },
  modeTextActive: { color: colors.text },
  gpsCard: { backgroundColor: colors.surfaceSoft, padding: 22, borderRadius: 22, borderWidth: 1, borderColor: colors.borderSoft },
  gpsTitle: { color: colors.text, fontSize: 24, fontWeight: '900', marginTop: 16 },
  gpsCopy: { color: colors.textSoft, fontSize: 14, lineHeight: 21, marginTop: 8 },
  gpsSports: { color: colors.brandOrangeSoft, fontSize: 12, fontWeight: '700', marginTop: 16 },
  gpsExplanation: { color: colors.textMuted, fontSize: 13, lineHeight: 21, marginTop: 18, marginBottom: 24 },
  gpsFootnote: { color: colors.textMuted, fontSize: 11, lineHeight: 17, marginTop: 14, textAlign: 'center' },
  manualNote: { color: colors.textSoft, fontSize: 12, lineHeight: 19, marginBottom: 18 },
  detailsToggle: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.borderSoft, marginBottom: 20 },
  detailsTitle: { color: colors.textSoft, fontSize: 14, fontWeight: '700' },
  detailsSubtitle: { color: colors.textMuted, fontSize: 11, marginTop: 4 },
  deporteContainer: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  deporteBtn: { flex: 1, backgroundColor: colors.surfaceSoft, borderRadius: 16, padding: 16, alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  deporteBtnActivo: { borderColor: colors.actionBlue, backgroundColor: '#162d4a' },
  deporteEmoji: { fontSize: 28, marginBottom: 6 },
  deporteLabel: { fontSize: 12, fontWeight: 'bold', color: colors.textMuted },
  deporteLabelActivo: { color: colors.actionBlue },
  distanciaCard: { backgroundColor: colors.surfaceSoft, borderRadius: 20, padding: 20, marginBottom: 20, alignItems: 'center' },
  distanciaLabel: { fontSize: 11, fontWeight: 'bold', color: colors.textMuted, letterSpacing: 2, marginBottom: 16 },
  distanciaRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  distanciaInput: { fontSize: 56, fontWeight: 'bold', color: colors.text, minWidth: 120, textAlign: 'center' },
  distanciaUnidad: { fontSize: 24, color: colors.textSoft, fontWeight: 'bold' },
  seccion: { marginBottom: 20 },
  seccionTitulo: { fontSize: 13, fontWeight: 'bold', color: colors.text, marginBottom: 4, letterSpacing: 0.5 },
  opcional: { fontSize: 12, color: colors.textMuted, fontWeight: 'normal' },
  evidenciaSubtitulo: { fontSize: 12, color: colors.textMuted, marginBottom: 12 },
  tiempoRow: { flexDirection: 'row', gap: 12 },
  tiempoInputWrapper: { flex: 1, backgroundColor: colors.surfaceSoft, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  tiempoInput: { fontSize: 22, fontWeight: 'bold', color: colors.text, minWidth: 40, textAlign: 'center' },
  tiempoUnidad: { fontSize: 13, color: colors.textSoft, fontWeight: 'bold' },
  evidenciaBotonesRow: { flexDirection: 'row', gap: 10 },
  evidenciaBtn: { flex: 1, backgroundColor: colors.surfaceSoft, borderRadius: 14, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: colors.actionBlue, flexDirection: 'row', justifyContent: 'center', gap: 8 },
  evidenciaBtnText: { color: colors.actionBlue, fontWeight: 'bold', fontSize: 14 },
  evidenciaPreviewWrapper: { position: 'relative', borderRadius: 14, overflow: 'hidden' },
  evidenciaPreview: { width: '100%', height: 200, borderRadius: 14 },
  evidenciaOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  evidenciaSubiendoText: { color: colors.text, marginTop: 8, fontWeight: 'bold' },
  evidenciaQuitarBtn: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  evidenciaQuitarText: { color: colors.text, fontSize: 12, fontWeight: 'bold' },
  fechaScroll: { marginBottom: 12 },
  fechaBtn: { backgroundColor: colors.surfaceSoft, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10, marginRight: 8, borderWidth: 2, borderColor: 'transparent' },
  fechaBtnActivo: { borderColor: colors.brandOrange, backgroundColor: '#162d4a' },
  fechaBtnText: { color: colors.textMuted, fontWeight: 'bold', fontSize: 13 },
  fechaBtnTextActivo: { color: colors.text },
  fechaSeleccionada: { fontSize: 13, color: colors.textSoft, marginTop: 4 },
  mensajeBox: { backgroundColor: '#2a1a1a', borderRadius: 12, padding: 14, marginBottom: 16 },
  mensajeExito: { backgroundColor: '#0a2a1a' },
  mensajeText: { color: colors.brandOrange, fontSize: 14, textAlign: 'center' },
  mensajeTextoExito: { color: colors.success },
  button: { backgroundColor: colors.brandOrange, paddingVertical: 16, borderRadius: 14, alignItems: 'center' },
  buttonDisabled: { backgroundColor: '#2a3a4a' },
  buttonText: { color: colors.text, fontWeight: 'bold', fontSize: 16 },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bannerSinReto: { backgroundColor: colors.surfaceSoft, borderRadius: 14, padding: 14, marginBottom: 20, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.actionBlue },
  bannerSinRetoEmoji: { fontSize: 28 },
  bannerSinRetoTitulo: { fontSize: 13, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
  bannerSinRetoDesc: { fontSize: 12, color: colors.actionBlue, lineHeight: 18 },
});
