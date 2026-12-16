import { StyleSheet, Text, View, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Clipboard, Alert, Image } from 'react-native';
import { useState, useEffect } from 'react';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback } from 'react';
import { supabase } from '../supabase';
import { ESTANDAR, EXTENDIDA, etiquetaVersion, etiquetaDeInscripcion, modalidadLegacy } from '../utils/versionDesafio';

// Versión nueva para el formulario de alta de desafíos (tipo run/ride solo por compatibilidad).
const versionNueva = (version) => ({ version, tipo: modalidadLegacy(version), label: etiquetaVersion(version), distancia_km: '' });

const BACKEND_URL = 'https://korva-app-production.up.railway.app';

// Adjunta la sesión real de Supabase Auth del admin logueado a cada request /admin/*.
// Si la respuesta no es OK (401/403/500, etc.), lanza una excepción en vez de
// devolver la response: así ningún llamador llega a parsear un cuerpo de error
// como si fueran los datos reales, y el estado previo del panel no se pisa.
const adminFetch = async (path, options = {}) => {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session?.access_token) {
    throw new Error('Sesión de admin inválida o expirada. Volvé a iniciar sesión.');
  }
  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${session.access_token}`,
  };
  const res = await fetch(`${BACKEND_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    let detalle = '';
    try {
      const body = await res.json();
      detalle = body?.error || '';
    } catch {
      // el body no era JSON o vino vacío; seguimos solo con el status
    }
    throw new Error(`Admin request falló (${res.status}): ${detalle || res.statusText}`);
  }
  return res;
};

// Evita mostrar varios Alert superpuestos cuando fallan varias cargas del panel
// al mismo tiempo (por ejemplo, un token vencido afecta a 2-3 requests a la vez).
let ultimaAlertaAuthAdmin = 0;
const mostrarErrorAuthAdmin = (mensaje) => {
  const ahora = Date.now();
  if (ahora - ultimaAlertaAuthAdmin < 4000) return;
  ultimaAlertaAuthAdmin = ahora;
  Alert.alert('Error de autenticación de Admin', mensaje || 'No se pudieron cargar los datos del panel. Volvé a iniciar sesión si el problema persiste.');
};

const CHECKPOINTS_DEFAULT = [
  { id: 'tolhuin', nombre: 'Tolhuin', kmFisico: 0, emoji: '🏘️', desc: 'El corazón de Tierra del Fuego.', datoRaro: '🧭 Km 0 de tu aventura.' },
  { id: 'lago_fagnano', nombre: 'Lago Fagnano', kmFisico: 20, emoji: '💧', desc: 'Lago partido por la Falla de Magallanes.', datoRaro: '⚡ Estás corriendo sobre una falla activa.' },
  { id: 'paso_garibaldi', nombre: 'Paso Garibaldi', kmFisico: 45, emoji: '⛰️', desc: 'Descubierto en 1935.', datoRaro: '🚙 El primer vehículo tardó 10 horas.' },
  { id: 'monte_olivia', nombre: 'Monte Olivia', kmFisico: 80, emoji: '🗻', desc: '1.326 metros sobre el Canal Beagle.', datoRaro: '🏔️ El guardián silencioso.' },
  { id: 'ushuaia', nombre: 'Ushuaia', kmFisico: 103, emoji: '🏁', desc: 'La ciudad más austral del mundo.', datoRaro: '🌍 El próximo punto habitado es la Antártida.' },
];

export default function AdminScreen() {
  const navigation = useNavigation();
  const [challenges, setChallenges] = useState([]);
  const [challengesActivos, setChallengesActivos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [tracking, setTracking] = useState({});
  const [mensaje, setMensaje] = useState('');
  const [filtro, setFiltro] = useState('pendientes');
  const [vista, setVista] = useState('envios');
  const [subiendoFoto, setSubiendoFoto] = useState(null);
  const [subiendoGaleria, setSubiendoGaleria] = useState(false);

  const [nuevoReto, setNuevoReto] = useState({
    title: '', description: '', historia: '', price_usd: '', price_ars: '',
    medal_image_url: '', link_mercadopago: '', link_shopify: '',
    modalidades: [versionNueva(ESTANDAR)],
  });
  const [creando, setCreando] = useState(false);

  const [retoEditando, setRetoEditando] = useState(null);
  const [formEditar, setFormEditar] = useState({
    title: '', description: '', historia: '', price_usd: '', price_ars: '',
    medal_image_url: '', imagen_portada: '', galeria: [],
    link_mercadopago: '', link_shopify: '', oferta_texto: '',
  });
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);

  const [challengeMapa, setChallengeMapa] = useState(null);
  const [checkpoints, setCheckpoints] = useState([]);
  const [guardandoMapa, setGuardandoMapa] = useState(false);

  // Evidencia expandida
  const [evidenciaExpandida, setEvidenciaExpandida] = useState(null);
  const [usuarioExpandido, setUsuarioExpandido] = useState(null);
  const [evidenciasAdmin, setEvidenciasAdmin] = useState([]);
  const [cargandoEvidencias, setCargandoEvidencias] = useState(false);
  const [metricas, setMetricas] = useState(null);
  const [cargandoMetricas, setCargandoMetricas] = useState(false);
  const [pedidosGrupales, setPedidosGrupales] = useState([]);
  const [cargandoGrupos, setCargandoGrupos] = useState(false);
  const [trackingGrupo, setTrackingGrupo] = useState({});
  const [enviandoGrupo, setEnviandoGrupo] = useState(null);
  const [grupoExpandido, setGrupoExpandido] = useState(null);
  const [registroGrupos, setRegistroGrupos] = useState([]);
  const [cargandoRegistro, setCargandoRegistro] = useState(false);

  const cargarRegistroGrupos = async () => {
    setCargandoRegistro(true);
    try {
      const res = await adminFetch('/admin/registro-grupos');
      const data = await res.json();
      setRegistroGrupos(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Error cargando registro grupos:', e);
      mostrarErrorAuthAdmin(e.message);
    } finally {
      setCargandoRegistro(false);
    }
  };

  const cargarPedidosGrupales = async () => {
    setCargandoGrupos(true);
    try {
      const res = await adminFetch('/admin/pedidos-grupales');
      const data = await res.json();
      setPedidosGrupales(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Error cargando pedidos grupales:', e);
      mostrarErrorAuthAdmin(e.message);
    } finally {
      setCargandoGrupos(false);
    }
  };

  const enviarGrupo = async (grupo) => {
    const ids = grupo.miembros.filter(m => m.status === 'completed').map(m => m.id);
    if (ids.length === 0) return;
    setEnviandoGrupo(grupo.group_id);
    try {
      const res = await adminFetch('/admin/grupo-enviado', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_challenge_ids: ids, tracking_number: trackingGrupo[grupo.group_id] || '' })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.detalle);
      Alert.alert('✅ Enviado', `${data.enviados} medalla(s) marcadas como enviadas.`);
      cargarPedidosGrupales();
    } catch (error) {
      Alert.alert('Error', 'No se pudo marcar el grupo como enviado.');
    } finally {
      setEnviandoGrupo(null);
    }
  };

  const cargarMetricas = async () => {
    setCargandoMetricas(true);
    try {
      const res = await adminFetch('/admin/metricas');
      const data = await res.json();
      setMetricas(data);
    } catch (e) {
      console.error('Error cargando métricas:', e);
      mostrarErrorAuthAdmin(e.message);
    } finally {
      setCargandoMetricas(false);
    }
  };

  useEffect(() => {
    if (vista === 'evidencias' && evidenciasAdmin.length === 0) {
      cargarEvidencias();
    }
    if (vista === 'metricas') {
      cargarMetricas();
    }
    if (vista === 'grupos') {
      cargarPedidosGrupales();
    }
    if (vista === 'registro_grupos') {
      cargarRegistroGrupos();
    }
  }, [vista]);

  useEffect(() => {
    cargarChallenges();
    cargarChallengesActivos();
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarChallenges();
      cargarChallengesActivos();
    }, [])
  );

  const cargarEvidencias = async () => {
    setCargandoEvidencias(true);
    try {
      const res = await adminFetch('/admin/evidencias');
      const data = await res.json();
      setEvidenciasAdmin(data || []);
    } catch (e) {
      console.error('Error cargando evidencias:', e);
    } finally {
      setCargandoEvidencias(false);
    }
  };

  const cargarChallenges = async () => {
    try {
      const res = await adminFetch('/admin/challenges-activos');
      const data = await res.json();
      setChallenges(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error:', error);
      mostrarErrorAuthAdmin(error.message);
    } finally {
      setCargando(false);
    }
  };

  const cargarChallengesActivos = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/challenges`);
      const data = await res.json();
      setChallengesActivos(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const subirFoto = async (carpeta, onSuccess) => {
    try {
      const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permiso.granted) {
        Alert.alert('Permiso requerido', 'Necesitamos acceso a tu galería para subir fotos.');
        return;
      }
      const resultado = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });
      if (resultado.canceled) return;
      const uri = resultado.assets[0].uri;

      // Convertir a base64
      const response = await fetch(uri);
      const blob = await response.blob();
      const reader = new FileReader();
      const base64 = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      // Subir via backend
      const res = await fetch(`${BACKEND_URL}/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64, carpeta, nombre: `${carpeta}_${Date.now()}.jpg` }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      onSuccess(data.url);
      Alert.alert('✅ Foto subida', 'La imagen fue cargada correctamente.');
    } catch (error) {
      Alert.alert('Error', 'No se pudo subir la foto.');
      console.error(error);
    }
  };

  const subirFotoCheckpoint = async (index) => {
    setSubiendoFoto(index);
    await subirFoto('checkpoints', (url) => actualizarCheckpoint(index, 'fotoUrl', url));
    setSubiendoFoto(null);
  };

  const subirImagenMedalla = async () => {
    await subirFoto('medallas', (url) => setFormEditar(p => ({ ...p, medal_image_url: url })));
  };

  const subirImagenPortada = async () => {
    await subirFoto('portadas', (url) => setFormEditar(p => ({ ...p, imagen_portada: url })));
  };

  const subirFotoGaleria = async () => {
    setSubiendoGaleria(true);
    await subirFoto('galeria', (url) => {
      setFormEditar(p => ({ ...p, galeria: [...(p.galeria || []), url] }));
    });
    setSubiendoGaleria(false);
  };

  const eliminarFotoGaleria = (index) => {
    setFormEditar(p => ({ ...p, galeria: p.galeria.filter((_, i) => i !== index) }));
  };

  const abrirEdicion = (challenge) => {
    setRetoEditando(challenge.id);
    setFormEditar({
      title: challenge.title || '',
      description: challenge.description || '',
      historia: challenge.historia || '',
      price_usd: challenge.price_usd?.toString() || '',
      price_ars: challenge.price_ars?.toString() || '',
      medal_image_url: challenge.medal_image_url || '',
      imagen_portada: challenge.imagen_portada || '',
      galeria: challenge.galeria || [],
      link_mercadopago: challenge.link_mercadopago || '',
      link_shopify: challenge.link_shopify || '',
      oferta_texto: challenge.oferta_texto || '',
    });
  };

  const guardarEdicion = async () => {
    if (!formEditar.title || !formEditar.price_usd) {
      Alert.alert('Faltan datos', 'Completá al menos título y precio.');
      return;
    }
    setGuardandoEdicion(true);
    try {
      const res = await adminFetch(`/admin/challenges/${retoEditando}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formEditar,
          price_usd: parseFloat(formEditar.price_usd),
          price_ars: formEditar.price_ars ? parseInt(formEditar.price_ars) : null,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.detalle);
      Alert.alert('✅ Reto actualizado', 'Los cambios fueron guardados.');
      setRetoEditando(null);
      cargarChallengesActivos();
    } catch (error) {
      Alert.alert('Error', 'No se pudo guardar.');
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const abrirMapa = (challenge) => {
    setChallengeMapa(challenge);
    const cps = challenge.checkpoints || CHECKPOINTS_DEFAULT;
    setCheckpoints(JSON.parse(JSON.stringify(cps)));
  };

  const actualizarCheckpoint = (index, campo, valor) => {
    setCheckpoints(prev => {
      const nuevo = [...prev];
      nuevo[index] = { ...nuevo[index], [campo]: campo === 'kmFisico' ? parseInt(valor) || 0 : valor };
      return nuevo;
    });
  };

  const guardarMapa = async () => {
    setGuardandoMapa(true);
    try {
      const res = await adminFetch(`/admin/challenges/${challengeMapa.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: challengeMapa.title,
          description: challengeMapa.description,
          historia: challengeMapa.historia,
          price_usd: challengeMapa.price_usd,
          medal_image_url: challengeMapa.medal_image_url,
          link_mercadopago: challengeMapa.link_mercadopago,
          link_shopify: challengeMapa.link_shopify,
          oferta_texto: challengeMapa.oferta_texto,
          checkpoints,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.detalle);
      Alert.alert('✅ Mapa guardado');
      setChallengeMapa(null);
      cargarChallengesActivos();
    } catch (error) {
      Alert.alert('Error', 'No se pudo guardar el mapa.');
    } finally {
      setGuardandoMapa(false);
    }
  };

  const resetearCheckpoints = () => {
    Alert.alert('Resetear checkpoints', '¿Volvés a los checkpoints por defecto?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Resetear', onPress: () => setCheckpoints(JSON.parse(JSON.stringify(CHECKPOINTS_DEFAULT))) }
    ]);
  };

  const enviarMedalla = async (ucId, nombre) => {
    const trackingNum = tracking[ucId] || '';
    try {
      const res = await adminFetch('/admin/medalla-enviada', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_challenge_id: ucId, tracking_number: trackingNum })
      });
      await res.json();
      setMensaje(`✅ Medalla enviada a ${nombre}!`);
      cargarChallenges();
      setTimeout(() => setMensaje(''), 3000);
    } catch (error) {
      setMensaje('Error al enviar');
    }
  };

  const copiarDireccion = (item) => {
    const d = item.direccion;
    if (!d) { Alert.alert('Sin dirección', 'Este usuario no tiene dirección guardada.'); return; }
    const texto = [
      `Destinatario: ${d.nombre}`,
      `Dirección: ${d.direccion}`,
      `Ciudad: ${d.ciudad}${d.codigo_postal ? `, ${d.codigo_postal}` : ''}`,
      `País: ${d.pais}`,
      d.telefono ? `Tel: ${d.telefono}` : null,
      `---`,
      `Usuario: ${item.usuario}`,
      `Email: ${item.email}`,
      `Reto: ${item.challenge}${item.version || item.modalidad ? ` (versión ${etiquetaDeInscripcion(item)})` : ''}`,
      `Km completados: ${item.km_completados}`,
    ].filter(Boolean).join('\n');
    Clipboard.setString(texto);
    Alert.alert('✅ Copiado', 'Datos de envío copiados al portapapeles.');
  };

  const diasDesdeCompletado = (completedAt) => {
    if (!completedAt) return null;
    return Math.floor((Date.now() - new Date(completedAt).getTime()) / (1000 * 60 * 60 * 24));
  };

  const agregarModalidad = () => {
    const versiones = nuevoReto.modalidades.map(m => m.version);
    const siguiente = !versiones.includes(ESTANDAR) ? ESTANDAR : !versiones.includes(EXTENDIDA) ? EXTENDIDA : null;
    if (!siguiente) { Alert.alert('Máximo 2 versiones (Estándar y Extendida)'); return; }
    setNuevoReto(prev => ({ ...prev, modalidades: [...prev.modalidades, versionNueva(siguiente)] }));
  };

  const quitarModalidad = (index) => {
    if (nuevoReto.modalidades.length === 1) { Alert.alert('Mínimo 1 versión'); return; }
    setNuevoReto(prev => ({ ...prev, modalidades: prev.modalidades.filter((_, i) => i !== index) }));
  };

  const actualizarModalidad = (index, campo, valor) => {
    setNuevoReto(prev => {
      const mods = [...prev.modalidades];
      mods[index] = { ...mods[index], [campo]: valor };
      return { ...prev, modalidades: mods };
    });
  };

  const crearReto = async () => {
    const { title, description, historia, price_usd, price_ars, medal_image_url, link_mercadopago, link_shopify, modalidades } = nuevoReto;
    if (!title || !description || !price_usd || modalidades.some(m => !m.distancia_km)) {
      Alert.alert('Faltan datos', 'Completá título, descripción, precio y distancias.');
      return;
    }
    setCreando(true);
    try {
      const modalidadesFormateadas = modalidades.map(m => ({ version: m.version, tipo: modalidadLegacy(m.version), label: etiquetaVersion(m.version), distancia_km: parseFloat(m.distancia_km) }));
      const res = await adminFetch('/admin/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, historia, price_usd: parseFloat(price_usd), price_ars: price_ars ? parseInt(price_ars) : null, medal_image_url, link_mercadopago, link_shopify, modalidades: modalidadesFormateadas, sport_type: 'multi' }) // cualquier deporte suma
      });
      const data = await res.json();
      if (data.error) throw new Error(data.detalle);
      Alert.alert('🎉 Reto creado', `"${title}" fue creado exitosamente.`);
      setNuevoReto({ title: '', description: '', historia: '', price_usd: '', price_ars: '', medal_image_url: '', link_mercadopago: '', link_shopify: '', modalidades: [versionNueva(ESTANDAR)] });
      setVista('envios');
      cargarChallengesActivos();
    } catch (error) {
      Alert.alert('Error', 'No se pudo crear el reto.');
    } finally {
      setCreando(false);
    }
  };

  const renderDireccion = (direccion) => {
    if (!direccion) return <View style={styles.sinDireccionBox}><Text style={styles.sinDireccion}>📍 Sin direccion guardada</Text></View>;
    return (
      <View style={styles.direccionBox}>
        <Text style={styles.direccionTitulo}>📦 ENVIAR A</Text>
        <Text style={styles.direccionNombre}>{direccion.nombre}</Text>
        <Text style={styles.direccionLinea}>🏠 {direccion.direccion}</Text>
        <Text style={styles.direccionLinea}>🏙️ {direccion.ciudad}, {direccion.codigo_postal}</Text>
        <Text style={styles.direccionLinea}>🌍 {direccion.pais}</Text>
        {direccion.telefono && <Text style={styles.direccionLinea}>📞 {direccion.telefono}</Text>}
      </View>
    );
  };

  const [menuAbierto, setMenuAbierto] = useState(false);

  const MENU_OPCIONES = [
    { id: 'envios',    emoji: '📬', label: 'Envíos' },
    { id: 'grupos',    emoji: '👥', label: 'Pedidos grupales' },
    { id: 'evidencias', emoji: '📸', label: 'Evidencias' },
    { id: 'metricas',  emoji: '📊', label: 'Métricas' },
    { id: 'editar',    emoji: '✏️', label: 'Editar retos' },
    { id: 'mapa',      emoji: '🗺️', label: 'Editar mapas' },
    { id: 'crear',     emoji: '➕', label: 'Nuevo reto' },
    { id: 'registro_grupos', emoji: '📋', label: 'Registro grupos' },
  ];
  const pendientes = challenges.filter(c => c.status === 'completed');
  const enviados = challenges.filter(c => c.status === 'shipped');
  const lista = filtro === 'pendientes' ? pendientes : enviados;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <Text style={styles.titulo}>⚙️ Admin</Text>

      {/* Temporal: diagnóstico de Apple Health (solo lectura, no envía nada) */}
      {__DEV__ && <TouchableOpacity
        style={[styles.menuBtn, { marginBottom: 12 }]}
        onPress={() => navigation.navigate('SaludDiagnostico')}
      >
        <Text style={styles.menuBtnEmoji}>❤️</Text>
        <Text style={styles.menuBtnLabel}>Diagnóstico Apple Health (temporal)</Text>
      </TouchableOpacity>}

      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]}
        onPress={() => navigation.navigate('CaminoSantiagoPrueba')}>
        <Text style={styles.menuBtnLabel}>Camino de Santiago · prueba del mapa</Text>
      </TouchableOpacity>}

      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]}
        onPress={() => navigation.navigate('ViaAppiaPrueba')}>
        <Text style={styles.menuBtnLabel}>Vía Appia · prueba local de ficha e hitos</Text>
      </TouchableOpacity>}

      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('MaestroDesafios')}><Text style={styles.menuBtnLabel}>Maestro creador de desafíos · DEV</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12, borderWidth: 1, borderColor: '#e86400' }]} onPress={() => navigation.navigate('MaestroVista', { piloto: 'capadocia' })}><Text style={styles.menuBtnLabel}>Capadocia · prueba 3D local</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12, borderWidth: 1, borderColor: '#e86400' }]} onPress={() => navigation.navigate('MaestroVista', { piloto: 'santorini' })}><Text style={styles.menuBtnLabel}>Santorini · prueba 3D local</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('MaestroUX')}><Text style={styles.menuBtnLabel}>UX · Mis retos y medallero (DEV)</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12, borderColor: '#e86400', borderWidth: 1 }]} onPress={() => navigation.navigate('MaestroPerfilPreview')}><Text style={styles.menuBtnLabel}>Perfil Korva · diseño nuevo (DEV)</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12, borderWidth: 1, borderColor: "#e86400" }]} onPress={() => navigation.navigate("MaestroMedalleroReal")}><Text style={styles.menuBtnLabel}>Mi medallero · datos reales (solo lectura DEV)</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('DolomitasPrueba')}><Text style={styles.menuBtnLabel}>Dolomitas · prueba 3D local</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('BrujulaPrueba')}><Text style={styles.menuBtnLabel}>Brújula · prueba 3D local</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('UyuniPrueba')}><Text style={styles.menuBtnLabel}>Uyuni · prueba 3D local</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('MedellinPrueba')}><Text style={styles.menuBtnLabel}>Medellin · prueba 3D local</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('NoruegaPrueba')}><Text style={styles.menuBtnLabel}>Noruega · prueba 3D local</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('FinlandiaPrueba')}><Text style={styles.menuBtnLabel}>Finlandia · prueba 3D local</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('AconcaguaPrueba')}><Text style={styles.menuBtnLabel}>Aconcagua · prueba 3D local</Text></TouchableOpacity>}
      {__DEV__ && <TouchableOpacity style={[styles.menuBtn, { marginBottom: 12 }]} onPress={() => navigation.navigate('ElChaltenPrueba')}>
        <Text style={styles.menuBtnLabel}>El Chaltén · prueba 3D local</Text>
      </TouchableOpacity>}

      {/* Menú desplegable */}
      <View style={styles.menuWrapper}>
        <TouchableOpacity
          style={styles.menuBtn}
          onPress={() => setMenuAbierto(!menuAbierto)}
        >
          <Text style={styles.menuBtnEmoji}>{MENU_OPCIONES.find(o => o.id === vista)?.emoji}</Text>
          <Text style={styles.menuBtnLabel}>{MENU_OPCIONES.find(o => o.id === vista)?.label}</Text>
          <Text style={styles.menuBtnChevron}>{menuAbierto ? '▲' : '▼'}</Text>
        </TouchableOpacity>

        {menuAbierto && (
          <View style={styles.menuDropdown}>
            {MENU_OPCIONES.map((op) => (
              <TouchableOpacity
                key={op.id}
                style={[styles.menuOpcion, vista === op.id && styles.menuOpcionActiva]}
                onPress={() => { setVista(op.id); setMenuAbierto(false); }}
              >
                <Text style={styles.menuOpcionEmoji}>{op.emoji}</Text>
                <Text style={[styles.menuOpcionLabel, vista === op.id && styles.menuOpcionLabelActiva]}>
                  {op.label}
                </Text>
                {vista === op.id && <Text style={styles.menuOpcionCheck}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {vista === 'envios' && (
        <>
          <View style={styles.resumenRow}>
            <View style={[styles.resumenCard, { borderColor: '#FC4C02' }]}><Text style={[styles.resumenNumero, { color: '#FC4C02' }]}>{pendientes.length}</Text><Text style={styles.resumenLabel}>Pendientes</Text></View>
            <View style={[styles.resumenCard, { borderColor: '#4CAF50' }]}><Text style={[styles.resumenNumero, { color: '#4CAF50' }]}>{enviados.length}</Text><Text style={styles.resumenLabel}>Enviadas</Text></View>
            <View style={[styles.resumenCard, { borderColor: '#1E6FD9' }]}><Text style={[styles.resumenNumero, { color: '#1E6FD9' }]}>{challenges.length}</Text><Text style={styles.resumenLabel}>Total</Text></View>
          </View>

          <View style={styles.filtroRow}>
            <TouchableOpacity style={[styles.filtroBtn, filtro === 'pendientes' && styles.filtroBtnActivo]} onPress={() => setFiltro('pendientes')}>
              <Text style={[styles.filtroText, filtro === 'pendientes' && styles.filtroTextActivo]}>🟡 Pendientes ({pendientes.length})</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.filtroBtn, filtro === 'enviadas' && styles.filtroBtnActivo]} onPress={() => setFiltro('enviadas')}>
              <Text style={[styles.filtroText, filtro === 'enviadas' && styles.filtroTextActivo]}>✅ Enviadas ({enviados.length})</Text>
            </TouchableOpacity>
          </View>

          {mensaje ? <View style={styles.mensajeBox}><Text style={styles.mensajeText}>{mensaje}</Text></View> : null}

          {cargando ? <ActivityIndicator size="large" color="#1E6FD9" style={{ marginTop: 40 }} /> :
            lista.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyEmoji}>{filtro === 'pendientes' ? '🎉' : '📭'}</Text>
                <Text style={styles.emptyText}>{filtro === 'pendientes' ? 'Todo al dia!' : 'Sin envios todavia'}</Text>
                <Text style={styles.emptySubtext}>{filtro === 'pendientes' ? 'No hay medallas pendientes' : 'Las medallas enviadas aparecen acá'}</Text>
              </View>
            ) : lista.map((item, index) => {
              const dias = diasDesdeCompletado(item.completed_at);
              const urgente = dias !== null && dias >= 3 && filtro === 'pendientes';
              return filtro === 'pendientes' ? (
                <View key={index} style={[styles.card, urgente && styles.cardUrgente]}>
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.deporte}>VERSIÓN {etiquetaDeInscripcion(item).toUpperCase()}</Text>
                      <Text style={styles.nombre}>{item.usuario}</Text>
                      <Text style={styles.challenge}>{item.challenge}</Text>
                    </View>
                    <View style={styles.rightColumn}>
                      <View style={styles.kmBadge}><Text style={styles.kmNumero}>{item.km_completados}</Text><Text style={styles.kmLabel}>km</Text></View>
                      {dias !== null && <Text style={[styles.diasText, urgente && styles.diasUrgente]}>{dias === 0 ? 'hoy' : `hace ${dias}d`}</Text>}
                    </View>
                  </View>
                  <Text style={styles.email}>{item.email}</Text>
                  {renderDireccion(item.direccion)}

                  {/* ✅ Evidencias de km manual */}
                  {item.evidencias && item.evidencias.length > 0 && (
                    <View style={styles.evidenciaAdminBox}>
                      <Text style={styles.evidenciaAdminLabel}>📸 EVIDENCIAS KM MANUAL ({item.evidencias.length})</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {item.evidencias.map((url, i) => (
                          <TouchableOpacity key={i} onPress={() => setEvidenciaExpandida(evidenciaExpandida === `${item.id}_${i}` ? null : `${item.id}_${i}`)}>
                            <Image
                              source={{ uri: url }}
                              style={[styles.evidenciaAdminImg, evidenciaExpandida === `${item.id}_${i}` && styles.evidenciaAdminImgExpandida, { marginRight: 8 }]}
                              resizeMode="contain"
                            />
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                      <Text style={styles.evidenciaAdminTap}>Tocá para expandir</Text>
                    </View>
                  )}

                  <TouchableOpacity style={styles.copiarBtn} onPress={() => copiarDireccion(item)}><Text style={styles.copiarBtnText}>📋 Copiar datos de envío</Text></TouchableOpacity>
                  <Text style={styles.label}>NUMERO DE TRACKING</Text>
                  <TextInput style={styles.input} value={tracking[item.id] || ''} onChangeText={(val) => setTracking({ ...tracking, [item.id]: val })} placeholder="Ej: AR123456789" placeholderTextColor="#4a6a8a" />
                  <TouchableOpacity style={styles.button} onPress={() => enviarMedalla(item.id, item.usuario)}><Text style={styles.buttonText}>📬 Marcar como enviada y notificar</Text></TouchableOpacity>
                </View>
              ) : (
                <View key={index} style={styles.cardShipped}>
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.deporte}>VERSIÓN {etiquetaDeInscripcion(item).toUpperCase()}</Text>
                      <Text style={styles.nombre}>{item.usuario}</Text>
                      <Text style={styles.challenge}>{item.challenge}</Text>
                    </View>
                    <View style={styles.shippedBadge}><Text style={styles.shippedBadgeText}>✅</Text></View>
                  </View>
                  <Text style={styles.email}>{item.email}</Text>
                  {renderDireccion(item.direccion)}
                  <TouchableOpacity style={styles.copiarBtn} onPress={() => copiarDireccion(item)}><Text style={styles.copiarBtnText}>📋 Copiar datos de envío</Text></TouchableOpacity>
                  {item.tracking_number && <View style={styles.trackingBox}><Text style={styles.trackingLabel}>TRACKING</Text><Text style={styles.trackingNum}>{item.tracking_number}</Text></View>}
                </View>
              );
            })
          }
        </>
      )}

      {vista === 'grupos' && (
        <View>
          {cargandoGrupos ? (
            <ActivityIndicator size="large" color="#1E6FD9" style={{ marginTop: 40 }} />
          ) : pedidosGrupales.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyEmoji}>📦</Text>
              <Text style={styles.emptyText}>Sin pedidos listos</Text>
              <Text style={styles.emptySubtext}>Acá aparecen los grupos cuando todos los miembros completen su desafío, o pasen 2 semanas desde el primero.</Text>
              <TouchableOpacity style={[styles.editarBtn, { marginTop: 16 }]} onPress={cargarPedidosGrupales}>
                <Text style={styles.editarBtnText}>↻ Actualizar</Text>
              </TouchableOpacity>
            </View>
          ) : (() => {
            const listos = pedidosGrupales.filter(g => !g.envio_parcial);
            const parciales = pedidosGrupales.filter(g => g.envio_parcial);

            return (
              <>
                {/* Resumen */}
                <View style={styles.resumenRow}>
                  <View style={[styles.resumenCard, { borderColor: '#4CAF50' }]}>
                    <Text style={[styles.resumenNumero, { color: '#4CAF50' }]}>{listos.length}</Text>
                    <Text style={styles.resumenLabel}>Listos</Text>
                  </View>
                  <View style={[styles.resumenCard, { borderColor: '#FC4C02' }]}>
                    <Text style={[styles.resumenNumero, { color: '#FC4C02' }]}>{parciales.length}</Text>
                    <Text style={styles.resumenLabel}>Parciales</Text>
                  </View>
                  <View style={[styles.resumenCard, { borderColor: '#1E6FD9' }]}>
                    <Text style={[styles.resumenNumero, { color: '#1E6FD9' }]}>{pedidosGrupales.length}</Text>
                    <Text style={styles.resumenLabel}>Total</Text>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
                  <TouchableOpacity style={[styles.editarBtn, { flex: 1 }]} onPress={cargarPedidosGrupales}>
                    <Text style={styles.editarBtnText}>↻ Actualizar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.editarBtn, { flex: 1, borderColor: '#4CAF50' }]}
                    onPress={async () => {
                      try {
                        const res = await adminFetch('/admin/export-envios');
                        if (!res.ok) throw new Error('No se pudo exportar el CSV.');
                        const csvText = await res.text();
                        const fileUri = `${FileSystem.cacheDirectory}korva_envios.csv`;
                        await FileSystem.writeAsStringAsync(fileUri, csvText, {
                          encoding: FileSystem.EncodingType.UTF8,
                        });
                        await Sharing.shareAsync(fileUri, {
                          mimeType: 'text/csv',
                          dialogTitle: 'Exportar CSV de envíos',
                        });
                      } catch (error) {
                        Alert.alert('Error', 'No se pudo exportar el CSV.');
                      }
                    }}
                  >
                    <Text style={[styles.editarBtnText, { color: '#4CAF50' }]}>⬇️ Exportar CSV</Text>
                  </TouchableOpacity>
                </View>

                {pedidosGrupales.map((grupo, i) => {
                  const expandido = grupoExpandido === grupo.group_id;
                  return (
                    <View key={i} style={[styles.card, grupo.envio_parcial && styles.cardUrgente, { paddingBottom: expandido ? 20 : 4 }]}>
                      {/* Header siempre visible — tocar para expandir */}
                      <TouchableOpacity onPress={() => setGrupoExpandido(expandido ? null : grupo.group_id)}>
                        <View style={styles.cardHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.deporte}>
                              {grupo.envio_parcial ? `⚠️ PARCIAL — hace ${grupo.dias_desde_primero}d` : '✅ LISTO'}
                            </Text>
                            <Text style={styles.nombre}>{grupo.comprador}</Text>
                            <Text style={styles.challenge}>{grupo.completados} de {grupo.total_miembros} completaron</Text>
                          </View>
                          <Text style={{ color: '#4a6a8a', fontSize: 18 }}>{expandido ? '▲' : '▼'}</Text>
                        </View>
                      </TouchableOpacity>

                      {expandido && (
                        <>
                          <Text style={styles.email}>{grupo.email}</Text>
                          {renderDireccion(grupo.direccion)}

                          {/* Lista de miembros */}
                          <View style={styles.sinDireccionBox}>
                            {grupo.miembros.map((m, j) => (
                              <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 }}>
                                <View style={{ flex: 1 }}>
                                  <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 'bold' }}>
                                    {m.status === 'completed' ? '✅' : '⏳'} {m.usuario}
                                  </Text>
                                  <Text style={{ color: '#A8CFFF', fontSize: 11 }}>
                                    {m.challenge} ({etiquetaDeInscripcion(m)}) · {m.km_completados} km
                                  </Text>
                                </View>
                                {m.status !== 'completed' && (
                                  <Text style={{ color: '#4a6a8a', fontSize: 11 }}>pendiente</Text>
                                )}
                              </View>
                            ))}
                          </View>

                          {grupo.envio_parcial && (
                            <Text style={[styles.evidenciaAdminTap, { color: '#FC4C02', marginBottom: 10 }]}>
                              Solo se enviarán las medallas de quienes completaron ({grupo.completados}). El resto quedará pendiente para un próximo envío.
                            </Text>
                          )}

                          <TouchableOpacity style={styles.copiarBtn} onPress={() => copiarDireccion({
                            direccion: grupo.direccion,
                            usuario: grupo.comprador,
                            email: grupo.email,
                            challenge: grupo.miembros.map(m => `${m.usuario} (${m.challenge})`).join(', '),
                            // grupo: sin versión individual
                            km_completados: '—',
                          })}>
                            <Text style={styles.copiarBtnText}>📋 Copiar datos de envío</Text>
                          </TouchableOpacity>

                          <Text style={styles.label}>NUMERO DE TRACKING</Text>
                          <TextInput
                            style={styles.input}
                            value={trackingGrupo[grupo.group_id] || ''}
                            onChangeText={(val) => setTrackingGrupo(prev => ({ ...prev, [grupo.group_id]: val }))}
                            placeholder="Ej: AR123456789"
                            placeholderTextColor="#4a6a8a"
                          />
                          <TouchableOpacity style={styles.button} onPress={() => enviarGrupo(grupo)} disabled={enviandoGrupo === grupo.group_id}>
                            {enviandoGrupo === grupo.group_id
                              ? <ActivityIndicator color="#FFFFFF" size="small" />
                              : <Text style={styles.buttonText}>📬 Marcar pedido como enviado y notificar</Text>
                            }
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  );
                })}
              </>
            );
          })()}
        </View>
      )}

      {vista === 'metricas' && (
        <View>
          {cargandoMetricas ? (
            <ActivityIndicator size="large" color="#1E6FD9" style={{ marginTop: 40 }} />
          ) : !metricas ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyEmoji}>📊</Text>
              <Text style={styles.emptyText}>Sin datos</Text>
              <TouchableOpacity style={[styles.editarBtn, { marginTop: 16 }]} onPress={cargarMetricas}>
                <Text style={styles.editarBtnText}>↻ Cargar métricas</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <TouchableOpacity style={[styles.editarBtn, { marginBottom: 16 }]} onPress={cargarMetricas}>
                <Text style={styles.editarBtnText}>↻ Actualizar</Text>
              </TouchableOpacity>

              {/* Usuarios */}
              <Text style={styles.metricaSeccion}>👥 Usuarios</Text>
              <View style={styles.metricaRow}>
                <View style={styles.metricaCard}>
                  <Text style={styles.metricaNumero}>{metricas.totalUsuarios}</Text>
                  <Text style={styles.metricaLabel}>Total</Text>
                </View>
                <View style={styles.metricaCard}>
                  <Text style={styles.metricaNumero}>{metricas.conStrava}</Text>
                  <Text style={styles.metricaLabel}>Con Strava</Text>
                </View>
                <View style={styles.metricaCard}>
                  <Text style={styles.metricaNumero}>{metricas.totalUsuarios > 0 ? Math.round((metricas.conStrava / metricas.totalUsuarios) * 100) : 0}%</Text>
                  <Text style={styles.metricaLabel}>Adopción</Text>
                </View>
              </View>

              {/* Retos */}
              <Text style={styles.metricaSeccion}>🏅 Retos</Text>
              <View style={styles.metricaRow}>
                <View style={[styles.metricaCard, { borderColor: '#1E6FD9' }]}>
                  <Text style={[styles.metricaNumero, { color: '#1E6FD9' }]}>{metricas.activos}</Text>
                  <Text style={styles.metricaLabel}>Activos</Text>
                </View>
                <View style={[styles.metricaCard, { borderColor: '#FC4C02' }]}>
                  <Text style={[styles.metricaNumero, { color: '#FC4C02' }]}>{metricas.completados}</Text>
                  <Text style={styles.metricaLabel}>Completados</Text>
                </View>
                <View style={[styles.metricaCard, { borderColor: '#4CAF50' }]}>
                  <Text style={[styles.metricaNumero, { color: '#4CAF50' }]}>{metricas.enviados}</Text>
                  <Text style={styles.metricaLabel}>Enviados</Text>
                </View>
              </View>

              {/* Km */}
              <Text style={styles.metricaSeccion}>🏃 Kilómetros</Text>
              <View style={styles.metricaRow}>
                <View style={styles.metricaCard}>
                  <Text style={styles.metricaNumero}>{parseFloat(metricas.kmTotales).toLocaleString('es-AR')}</Text>
                  <Text style={styles.metricaLabel}>km totales</Text>
                </View>
                <View style={styles.metricaCard}>
                  <Text style={styles.metricaNumero}>{parseFloat(metricas.kmStrava).toLocaleString('es-AR')}</Text>
                  <Text style={styles.metricaLabel}>via Strava</Text>
                </View>
                <View style={styles.metricaCard}>
                  <Text style={styles.metricaNumero}>{parseFloat(metricas.kmManual).toLocaleString('es-AR')}</Text>
                  <Text style={styles.metricaLabel}>manual</Text>
                </View>
              </View>
              <View style={styles.metricaTotalActividades}>
                <Text style={styles.metricaTotalActividadesText}>📋 {metricas.totalActividades} actividades registradas en total</Text>
              </View>

              {/* Por challenge */}
              <Text style={styles.metricaSeccion}>📍 Por challenge</Text>
              {Object.entries(metricas.porChallenge).map(([titulo, datos], i) => (
                <View key={i} style={styles.metricaChallengeCard}>
                  <Text style={styles.metricaChallengeTitulo}>{titulo}</Text>
                  <View style={styles.metricaRow}>
                    <View style={styles.metricaCardSmall}>
                      <Text style={styles.metricaNumeroSmall}>{datos.activos}</Text>
                      <Text style={styles.metricaLabelSmall}>activos</Text>
                    </View>
                    <View style={styles.metricaCardSmall}>
                      <Text style={styles.metricaNumeroSmall}>{datos.completados}</Text>
                      <Text style={styles.metricaLabelSmall}>completados</Text>
                    </View>
                    <View style={styles.metricaCardSmall}>
                      <Text style={styles.metricaNumeroSmall}>{datos.enviados}</Text>
                      <Text style={styles.metricaLabelSmall}>enviados</Text>
                    </View>
                    <View style={styles.metricaCardSmall}>
                      <Text style={styles.metricaNumeroSmall}>{parseFloat(datos.kmTotales).toFixed(0)}</Text>
                      <Text style={styles.metricaLabelSmall}>km</Text>
                    </View>
                  </View>
                </View>
              ))}
            </>
          )}
        </View>
      )}

      {vista === 'evidencias' && (
        <View>
          {cargandoEvidencias ? (
            <ActivityIndicator size="large" color="#1E6FD9" style={{ marginTop: 40 }} />
          ) : evidenciasAdmin.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyEmoji}>📸</Text>
              <Text style={styles.emptyText}>Sin evidencias todavía</Text>
              <Text style={styles.emptySubtext}>Aparecen acá cuando usuarios suban fotos en registro manual</Text>
              <TouchableOpacity style={[styles.editarBtn, { marginTop: 16 }]} onPress={cargarEvidencias}>
                <Text style={styles.editarBtnText}>↻ Cargar evidencias</Text>
              </TouchableOpacity>
            </View>
          ) : (() => {
            // Agrupar por usuario
            const porUsuario = {};
            evidenciasAdmin.forEach(act => {
              const userId = act.user_id;
              if (!porUsuario[userId]) {
                porUsuario[userId] = {
                  nombre: act.users?.name || 'Sin nombre',
                  email: act.users?.email || '',
                  actividades: [],
                };
              }
              porUsuario[userId].actividades.push(act);
            });

            return (
              <>
                <TouchableOpacity style={[styles.editarBtn, { marginBottom: 16 }]} onPress={cargarEvidencias}>
                  <Text style={styles.editarBtnText}>↻ Actualizar</Text>
                </TouchableOpacity>
                {Object.entries(porUsuario).map(([userId, datos]) => (
                  <View key={userId} style={styles.evidenciaUsuarioCard}>
                    <TouchableOpacity
                      style={styles.evidenciaUsuarioHeader}
                      onPress={() => setUsuarioExpandido(usuarioExpandido === userId ? null : userId)}
                    >
                      <View style={styles.evidenciaUsuarioAvatar}>
                        <Text style={styles.evidenciaUsuarioLetra}>
                          {datos.nombre?.charAt(0)?.toUpperCase() || '?'}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.evidenciaUsuarioNombre}>{datos.nombre}</Text>
                        <Text style={styles.evidenciaUsuarioEmail}>{datos.email}</Text>
                        <Text style={styles.evidenciaUsuarioCount}>{datos.actividades.length} evidencia{datos.actividades.length !== 1 ? 's' : ''}</Text>
                      </View>
                      <Text style={{ color: '#4a6a8a', fontSize: 18 }}>
                        {usuarioExpandido === userId ? '▲' : '▼'}
                      </Text>
                    </TouchableOpacity>

                    {usuarioExpandido === userId && (
                      <View style={styles.evidenciaActividadesList}>
                        {datos.actividades.map((act, i) => (
                          <View key={i} style={styles.evidenciaActividadItem}>
                            <View style={styles.evidenciaActividadInfo}>
                              <Text style={styles.evidenciaActividadKm}>
                                {act.sport_type === 'run' ? '🏃' : '🚴'} {parseFloat(act.distance_km).toFixed(1)} km
                              </Text>
                              <Text style={styles.evidenciaActividadFecha}>
                                {new Date(act.recorded_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })}
                              </Text>
                            </View>
                            <TouchableOpacity
                              onPress={() => setEvidenciaExpandida(evidenciaExpandida === `ev_${act.id}` ? null : `ev_${act.id}`)}
                            >
                              <Image
                                source={{ uri: act.evidencia_url }}
                                style={[
                                  styles.evidenciaAdminImg,
                                  evidenciaExpandida === `ev_${act.id}` && styles.evidenciaAdminImgExpandida
                                ]}
                                resizeMode="contain"
                              />
                              <Text style={styles.evidenciaAdminTap}>
                                {evidenciaExpandida === `ev_${act.id}` ? '↑ Reducir' : '↓ Expandir'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                ))}
              </>
            );
          })()}
        </View>
      )}

      {vista === 'editar' && (
        <View>
          {challengesActivos.length === 0 ? (
            <View style={styles.emptyCard}><Text style={styles.emptyEmoji}>📭</Text><Text style={styles.emptyText}>Sin retos activos</Text></View>
          ) : retoEditando ? (
            <View style={styles.formCard}>
              <View style={styles.editarHeader}>
                <Text style={styles.formTitulo}>✏️ Editando reto</Text>
                <TouchableOpacity onPress={() => setRetoEditando(null)}><Text style={styles.cancelarEdicionText}>✕ Cancelar</Text></TouchableOpacity>
              </View>
              <Text style={styles.formLabel}>Título *</Text>
              <TextInput style={styles.input} value={formEditar.title} onChangeText={v => setFormEditar(p => ({ ...p, title: v }))} placeholderTextColor="#4a6a8a" />
              <Text style={styles.formLabel}>Descripción corta *</Text>
              <TextInput style={[styles.input, { height: 70, textAlignVertical: 'top' }]} value={formEditar.description} onChangeText={v => setFormEditar(p => ({ ...p, description: v }))} placeholderTextColor="#4a6a8a" multiline />
              <Text style={styles.formLabel}>Historia</Text>
              <TextInput style={[styles.input, { height: 100, textAlignVertical: 'top' }]} value={formEditar.historia} onChangeText={v => setFormEditar(p => ({ ...p, historia: v }))} placeholderTextColor="#4a6a8a" multiline />
              <Text style={styles.formLabel}>Precio USD *</Text>
              <TextInput style={styles.input} value={formEditar.price_usd} onChangeText={v => setFormEditar(p => ({ ...p, price_usd: v }))} placeholderTextColor="#4a6a8a" keyboardType="numeric" />
              <Text style={styles.formLabel}>Precio ARS</Text>
              <TextInput style={styles.input} value={formEditar.price_ars} onChangeText={v => setFormEditar(p => ({ ...p, price_ars: v }))} placeholder="Ej: 49990" placeholderTextColor="#4a6a8a" keyboardType="numeric" />
              <Text style={styles.formLabel}>🏅 Imagen medalla</Text>
              {formEditar.medal_image_url ? (
                <View style={styles.fotoPreviewWrapper}>
                  <Image source={{ uri: formEditar.medal_image_url }} style={styles.fotoPreview} resizeMode="cover" />
                  <TouchableOpacity style={styles.fotoChangeBtn} onPress={subirImagenMedalla}><Text style={styles.fotoChangeBtnText}>🖼️ Cambiar imagen</Text></TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.fotoUploadBtn} onPress={subirImagenMedalla}><Text style={styles.fotoUploadBtnText}>📷 Subir imagen medalla</Text></TouchableOpacity>
              )}
              <TextInput style={[styles.input, { marginTop: 8 }]} value={formEditar.medal_image_url} onChangeText={v => setFormEditar(p => ({ ...p, medal_image_url: v }))} placeholder="O pegá una URL..." placeholderTextColor="#4a6a8a" />
              <Text style={styles.formLabel}>🖼️ Imagen portada</Text>
              {formEditar.imagen_portada ? (
                <View style={styles.fotoPreviewWrapper}>
                  <Image source={{ uri: formEditar.imagen_portada }} style={styles.fotoPreview} resizeMode="cover" />
                  <TouchableOpacity style={styles.fotoChangeBtn} onPress={subirImagenPortada}><Text style={styles.fotoChangeBtnText}>🖼️ Cambiar portada</Text></TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.fotoUploadBtn} onPress={subirImagenPortada}><Text style={styles.fotoUploadBtnText}>📷 Subir imagen portada</Text></TouchableOpacity>
              )}
              <TextInput style={[styles.input, { marginTop: 8 }]} value={formEditar.imagen_portada} onChangeText={v => setFormEditar(p => ({ ...p, imagen_portada: v }))} placeholder="O pegá una URL..." placeholderTextColor="#4a6a8a" />
              <Text style={styles.formLabel}>📸 Galería de fotos</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                {(formEditar.galeria || []).map((url, i) => (
                  <View key={i} style={styles.galeriaAdminItem}>
                    <Image source={{ uri: url }} style={styles.galeriaAdminImg} resizeMode="cover" />
                    <TouchableOpacity style={styles.galeriaEliminarBtn} onPress={() => eliminarFotoGaleria(i)}>
                      <Text style={styles.galeriaEliminarText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ))}
                <TouchableOpacity style={styles.galeriaAgregarBtn} onPress={subirFotoGaleria} disabled={subiendoGaleria}>
                  {subiendoGaleria ? <ActivityIndicator color="#1E6FD9" size="small" /> : <Text style={styles.galeriaAgregarText}>+ Agregar</Text>}
                </TouchableOpacity>
              </ScrollView>
              <Text style={styles.formLabel}>🇦🇷 Link MercadoPago</Text>
              <TextInput style={styles.input} value={formEditar.link_mercadopago} onChangeText={v => setFormEditar(p => ({ ...p, link_mercadopago: v }))} placeholderTextColor="#4a6a8a" />
              <Text style={styles.formLabel}>🌍 Link Shopify</Text>
              <TextInput style={styles.input} value={formEditar.link_shopify} onChangeText={v => setFormEditar(p => ({ ...p, link_shopify: v }))} placeholderTextColor="#4a6a8a" />
              <Text style={styles.formLabel}>🔥 Oferta</Text>
              <TextInput style={styles.input} value={formEditar.oferta_texto} onChangeText={v => setFormEditar(p => ({ ...p, oferta_texto: v }))} placeholder="Ej: 2do reto 50% off" placeholderTextColor="#4a6a8a" />
              <TouchableOpacity style={styles.crearBtn} onPress={guardarEdicion} disabled={guardandoEdicion}>
                {guardandoEdicion ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.crearBtnText}>💾 Guardar cambios</Text>}
              </TouchableOpacity>
            </View>
          ) : (
            challengesActivos.map((c, i) => (
              <View key={i} style={styles.retoCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.retoTitulo}>{c.title}</Text>
                  <Text style={styles.retoPrecio}>USD ${c.price_usd}</Text>
                  {c.oferta_texto && <Text style={styles.retoOferta}>🔥 {c.oferta_texto}</Text>}
                </View>
                <TouchableOpacity style={styles.editarBtn} onPress={() => abrirEdicion(c)}>
                  <Text style={styles.editarBtnText}>✏️ Editar</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      )}

      {vista === 'mapa' && (
        <View>
          {challengesActivos.length === 0 ? (
            <View style={styles.emptyCard}><Text style={styles.emptyEmoji}>📭</Text><Text style={styles.emptyText}>Sin retos activos</Text></View>
          ) : challengeMapa ? (
            <View style={styles.formCard}>
              <View style={styles.editarHeader}>
                <Text style={styles.formTitulo}>🗺️ {challengeMapa.title}</Text>
                <TouchableOpacity onPress={() => setChallengeMapa(null)}><Text style={styles.cancelarEdicionText}>✕ Cancelar</Text></TouchableOpacity>
              </View>
              <TouchableOpacity style={styles.resetBtn} onPress={resetearCheckpoints}>
                <Text style={styles.resetBtnText}>↻ Resetear a valores por defecto</Text>
              </TouchableOpacity>
              {checkpoints.map((cp, index) => (
                <View key={cp.id} style={styles.checkpointCard}>
                  <View style={styles.checkpointHeader}>
                    <Text style={styles.checkpointEmoji}>{cp.emoji}</Text>
                    <Text style={styles.checkpointNombre}>{cp.nombre}</Text>
                    <View style={styles.kmBadgeSmall}>
                      <TextInput style={styles.kmInput} value={cp.kmFisico?.toString()} onChangeText={v => actualizarCheckpoint(index, 'kmFisico', v)} keyboardType="numeric" placeholderTextColor="#4a6a8a" />
                      <Text style={styles.kmInputLabel}>km</Text>
                    </View>
                  </View>
                  <Text style={styles.formLabel}>Emoji</Text>
                  <TextInput style={styles.input} value={cp.emoji} onChangeText={v => actualizarCheckpoint(index, 'emoji', v)} placeholderTextColor="#4a6a8a" />
                  <Text style={styles.formLabel}>Nombre</Text>
                  <TextInput style={styles.input} value={cp.nombre} onChangeText={v => actualizarCheckpoint(index, 'nombre', v)} placeholderTextColor="#4a6a8a" />
                  <Text style={styles.formLabel}>Descripción</Text>
                  <TextInput style={[styles.input, { height: 80, textAlignVertical: 'top' }]} value={cp.desc} onChangeText={v => actualizarCheckpoint(index, 'desc', v)} placeholderTextColor="#4a6a8a" multiline />
                  <Text style={styles.formLabel}>Dato curioso</Text>
                  <TextInput style={[styles.input, { height: 60, textAlignVertical: 'top' }]} value={cp.datoRaro} onChangeText={v => actualizarCheckpoint(index, 'datoRaro', v)} placeholderTextColor="#4a6a8a" multiline />
                  <Text style={styles.formLabel}>Foto del lugar</Text>
                  {cp.fotoUrl ? (
                    <View style={styles.fotoPreviewWrapper}>
                      <Image source={{ uri: cp.fotoUrl }} style={styles.fotoPreview} resizeMode="cover" />
                      <TouchableOpacity style={styles.fotoChangeBtn} onPress={() => subirFotoCheckpoint(index)}>
                        <Text style={styles.fotoChangeBtnText}>🖼️ Cambiar foto</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity style={styles.fotoUploadBtn} onPress={() => subirFotoCheckpoint(index)} disabled={subiendoFoto === index}>
                      {subiendoFoto === index ? <ActivityIndicator color="#1E6FD9" size="small" /> : <Text style={styles.fotoUploadBtnText}>📷 Subir foto desde galería</Text>}
                    </TouchableOpacity>
                  )}
                  <TextInput style={[styles.input, { marginTop: 8 }]} value={cp.fotoUrl || ''} onChangeText={v => actualizarCheckpoint(index, 'fotoUrl', v)} placeholder="O pegá una URL..." placeholderTextColor="#4a6a8a" />
                </View>
              ))}
              <TouchableOpacity style={styles.crearBtn} onPress={guardarMapa} disabled={guardandoMapa}>
                {guardandoMapa ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.crearBtnText}>💾 Guardar mapa</Text>}
              </TouchableOpacity>
            </View>
          ) : (
            challengesActivos.map((c, i) => (
              <View key={i} style={styles.retoCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.retoTitulo}>{c.title}</Text>
                  <Text style={styles.retoPrecio}>{c.checkpoints ? '✅ Mapa configurado' : '⚠️ Usando defaults'}</Text>
                </View>
                <TouchableOpacity style={styles.editarBtn} onPress={() => abrirMapa(c)}>
                  <Text style={styles.editarBtnText}>🗺️ Editar</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      )}

      {vista === 'registro_grupos' && (
        <View>
          {cargandoRegistro ? (
            <ActivityIndicator size="large" color="#1E6FD9" style={{ marginTop: 40 }} />
          ) : registroGrupos.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyEmoji}>📋</Text>
              <Text style={styles.emptyText}>Sin grupos registrados</Text>
              <TouchableOpacity style={[styles.editarBtn, { marginTop: 16 }]} onPress={cargarRegistroGrupos}>
                <Text style={styles.editarBtnText}>↻ Actualizar</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.resumenRow}>
                <View style={[styles.resumenCard, { borderColor: '#1E6FD9' }]}>
                  <Text style={[styles.resumenNumero, { color: '#1E6FD9' }]}>{registroGrupos.length}</Text>
                  <Text style={styles.resumenLabel}>Grupos</Text>
                </View>
                <View style={[styles.resumenCard, { borderColor: '#FC4C02' }]}>
                  <Text style={[styles.resumenNumero, { color: '#FC4C02' }]}>{registroGrupos.reduce((s, g) => s + g.total_miembros, 0)}</Text>
                  <Text style={styles.resumenLabel}>Inscriptos</Text>
                </View>
                <View style={[styles.resumenCard, { borderColor: '#4CAF50' }]}>
                  <Text style={[styles.resumenNumero, { color: '#4CAF50' }]}>{registroGrupos.reduce((s, g) => s + g.completados, 0)}</Text>
                  <Text style={styles.resumenLabel}>Completados</Text>
                </View>
              </View>
              <TouchableOpacity style={[styles.editarBtn, { marginBottom: 16 }]} onPress={cargarRegistroGrupos}>
                <Text style={styles.editarBtnText}>↻ Actualizar</Text>
              </TouchableOpacity>
              {registroGrupos.map((grupo, i) => (
                <View key={i} style={styles.card}>
                  <TouchableOpacity onPress={() => setGrupoExpandido(grupoExpandido === `reg_${grupo.group_id}` ? null : `reg_${grupo.group_id}`)}>
                    <View style={styles.cardHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.deporte}>👑 COMPRADOR</Text>
                        <Text style={styles.nombre}>{grupo.comprador}</Text>
                        <Text style={styles.email}>{grupo.email}</Text>
                        <Text style={styles.challenge}>{grupo.total_miembros} persona{grupo.total_miembros !== 1 ? 's' : ''} · {grupo.completados} completado{grupo.completados !== 1 ? 's' : ''}</Text>
                      </View>
                      <Text style={{ color: '#4a6a8a', fontSize: 18 }}>{grupoExpandido === `reg_${grupo.group_id}` ? '▲' : '▼'}</Text>
                    </View>
                  </TouchableOpacity>
                  {grupoExpandido === `reg_${grupo.group_id}` && (
                    <View style={styles.sinDireccionBox}>
                      {grupo.miembros.map((m, j) => (
                        <View key={j} style={{ paddingVertical: 8, borderBottomWidth: j < grupo.miembros.length - 1 ? 1 : 0, borderBottomColor: '#1E3A5F' }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 'bold' }}>
                                {m.es_comprador ? '👑 ' : '🎟️ '}{m.usuario || 'Sin nombre'}
                                {m.es_comprador ? ' (comprador)' : ''}
                              </Text>
                              <Text style={{ color: '#A8CFFF', fontSize: 12, marginTop: 2 }}>{m.email}</Text>
                              <Text style={{ color: '#4a6a8a', fontSize: 11, marginTop: 2 }}>
                                {m.challenge} ({etiquetaDeInscripcion(m)}) · {parseFloat(m.km_completados || 0).toFixed(1)} km
                              </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text style={{ 
                                color: m.status === 'shipped' ? '#4CAF50' : m.status === 'completed' ? '#FC4C02' : '#4a6a8a',
                                fontWeight: 'bold', fontSize: 11
                              }}>
                                {m.status === 'shipped' ? '✅ enviado' : m.status === 'completed' ? '🏅 completado' : '⏳ activo'}
                              </Text>
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ))}
            </>
          )}
        </View>
      )}

      {vista === 'crear' && (
        <View style={styles.formCard}>
          <Text style={styles.formTitulo}>➕ Nuevo reto</Text>
          <Text style={styles.formLabel}>Título *</Text>
          <TextInput style={styles.input} value={nuevoReto.title} onChangeText={v => setNuevoReto(p => ({ ...p, title: v }))} placeholder="Ej: Fin del Mundo" placeholderTextColor="#4a6a8a" />
          <Text style={styles.formLabel}>Descripción corta *</Text>
          <TextInput style={[styles.input, { height: 70, textAlignVertical: 'top' }]} value={nuevoReto.description} onChangeText={v => setNuevoReto(p => ({ ...p, description: v }))} placeholder="Texto corto..." placeholderTextColor="#4a6a8a" multiline />
          <Text style={styles.formLabel}>Historia</Text>
          <TextInput style={[styles.input, { height: 120, textAlignVertical: 'top' }]} value={nuevoReto.historia} onChangeText={v => setNuevoReto(p => ({ ...p, historia: v }))} placeholder="La historia del reto..." placeholderTextColor="#4a6a8a" multiline />
          <Text style={styles.formLabel}>Precio USD *</Text>
          <TextInput style={styles.input} value={nuevoReto.price_usd} onChangeText={v => setNuevoReto(p => ({ ...p, price_usd: v }))} placeholder="Ej: 49" placeholderTextColor="#4a6a8a" keyboardType="numeric" />
          <Text style={styles.formLabel}>Precio ARS</Text>
          <TextInput style={styles.input} value={nuevoReto.price_ars} onChangeText={v => setNuevoReto(p => ({ ...p, price_ars: v }))} placeholder="Ej: 49990" placeholderTextColor="#4a6a8a" keyboardType="numeric" />
          <Text style={styles.formLabel}>URL imagen medalla</Text>
          <TextInput style={styles.input} value={nuevoReto.medal_image_url} onChangeText={v => setNuevoReto(p => ({ ...p, medal_image_url: v }))} placeholder="https://..." placeholderTextColor="#4a6a8a" />
          <Text style={styles.formLabel}>🇦🇷 Link MercadoPago</Text>
          <TextInput style={styles.input} value={nuevoReto.link_mercadopago} onChangeText={v => setNuevoReto(p => ({ ...p, link_mercadopago: v }))} placeholder="https://mercadopago.com..." placeholderTextColor="#4a6a8a" />
          <Text style={styles.formLabel}>🌍 Link Shopify</Text>
          <TextInput style={styles.input} value={nuevoReto.link_shopify} onChangeText={v => setNuevoReto(p => ({ ...p, link_shopify: v }))} placeholder="https://korva.run/..." placeholderTextColor="#4a6a8a" />
          <Text style={styles.formLabel}>Versiones (distancia) *</Text>
          {nuevoReto.modalidades.map((m, i) => (
            <View key={i} style={styles.modalidadRow}>
              <View style={styles.modalidadTipo}><Text style={styles.modalidadTipoText}>{etiquetaVersion(m.version)}</Text></View>
              <TextInput style={[styles.input, { flex: 1, marginBottom: 0 }]} value={m.distancia_km} onChangeText={v => actualizarModalidad(i, 'distancia_km', v)} placeholder="km" placeholderTextColor="#4a6a8a" keyboardType="numeric" />
              <TouchableOpacity style={styles.quitarBtn} onPress={() => quitarModalidad(i)}><Text style={styles.quitarBtnText}>✕</Text></TouchableOpacity>
            </View>
          ))}
          {nuevoReto.modalidades.length < 2 && (
            <TouchableOpacity style={styles.agregarModalidadBtn} onPress={agregarModalidad}>
              <Text style={styles.agregarModalidadText}>+ Agregar versión</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.crearBtn} onPress={crearReto} disabled={creando}>
            {creando ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.crearBtnText}>🎉 Crear reto</Text>}
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#0D1B2A' },
  container: { padding: 24, paddingTop: 60, paddingBottom: 40 },
  titulo: { fontSize: 26, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 16 },
  metricaSeccion: { fontSize: 13, fontWeight: 'bold', color: '#A8CFFF', letterSpacing: 1, marginBottom: 10, marginTop: 4 },
  metricaRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  metricaCard: { flex: 1, backgroundColor: '#1E3A5F', borderRadius: 12, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: '#2a4a6a' },
  metricaNumero: { fontSize: 24, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 4 },
  metricaLabel: { fontSize: 10, color: '#A8CFFF', textAlign: 'center', letterSpacing: 0.5 },
  metricaTotalActividades: { backgroundColor: '#1E3A5F', borderRadius: 12, padding: 14, alignItems: 'center', marginBottom: 20 },
  metricaTotalActividadesText: { fontSize: 13, color: '#A8CFFF', fontWeight: 'bold' },
  metricaChallengeCard: { backgroundColor: '#1E3A5F', borderRadius: 14, padding: 16, marginBottom: 10 },
  metricaChallengeTitulo: { fontSize: 14, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 10 },
  metricaCardSmall: { flex: 1, backgroundColor: '#0D1B2A', borderRadius: 10, padding: 10, alignItems: 'center' },
  metricaNumeroSmall: { fontSize: 18, fontWeight: 'bold', color: '#FC4C02', marginBottom: 2 },
  metricaLabelSmall: { fontSize: 9, color: '#4a6a8a', textAlign: 'center' },
  evidenciaUsuarioCard: { backgroundColor: '#1E3A5F', borderRadius: 16, marginBottom: 12, overflow: 'hidden' },
  evidenciaUsuarioHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  evidenciaUsuarioAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1E6FD9', alignItems: 'center', justifyContent: 'center' },
  evidenciaUsuarioLetra: { fontSize: 18, fontWeight: 'bold', color: '#FFFFFF' },
  evidenciaUsuarioNombre: { fontSize: 15, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 2 },
  evidenciaUsuarioEmail: { fontSize: 12, color: '#4a6a8a', marginBottom: 2 },
  evidenciaUsuarioCount: { fontSize: 11, color: '#FC4C02', fontWeight: 'bold' },
  evidenciaActividadesList: { borderTopWidth: 1, borderTopColor: '#0D1B2A', padding: 16, gap: 16 },
  evidenciaActividadItem: { backgroundColor: '#0D1B2A', borderRadius: 12, padding: 12 },
  evidenciaActividadInfo: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  evidenciaActividadKm: { fontSize: 14, fontWeight: 'bold', color: '#FFFFFF' },
  evidenciaActividadFecha: { fontSize: 12, color: '#4a6a8a' },
  menuWrapper: { marginBottom: 20, zIndex: 100 },
  menuBtn: { backgroundColor: '#1E3A5F', borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderColor: '#FC4C02' },
  menuBtnEmoji: { fontSize: 18 },
  menuBtnLabel: { flex: 1, color: '#FFFFFF', fontWeight: 'bold', fontSize: 15 },
  menuBtnChevron: { color: '#FC4C02', fontSize: 14, fontWeight: 'bold' },
  menuDropdown: { backgroundColor: '#1E3A5F', borderRadius: 14, marginTop: 4, borderWidth: 1, borderColor: '#2a4a6a', overflow: 'hidden' },
  menuOpcion: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: '#2a4a6a' },
  menuOpcionActiva: { backgroundColor: '#0D1B2A' },
  menuOpcionEmoji: { fontSize: 18, width: 28 },
  menuOpcionLabel: { flex: 1, color: '#A8CFFF', fontSize: 15, fontWeight: 'bold' },
  menuOpcionLabelActiva: { color: '#FFFFFF' },
  menuOpcionCheck: { color: '#FC4C02', fontSize: 16, fontWeight: 'bold' },
  vistaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  vistaBtn: { flex: 1, backgroundColor: '#1E3A5F', borderRadius: 12, padding: 10, alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  vistaBtnActivo: { borderColor: '#FC4C02' },
  vistaText: { color: '#4a6a8a', fontWeight: 'bold', fontSize: 11 },
  vistaTextActivo: { color: '#FFFFFF' },
  resumenRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  resumenCard: { flex: 1, backgroundColor: '#1E3A5F', borderRadius: 14, padding: 14, alignItems: 'center', borderWidth: 1 },
  resumenNumero: { fontSize: 28, fontWeight: 'bold', marginBottom: 2 },
  resumenLabel: { fontSize: 11, color: '#A8CFFF', letterSpacing: 0.5 },
  filtroRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  filtroBtn: { flex: 1, backgroundColor: '#1E3A5F', borderRadius: 12, padding: 12, alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  filtroBtnActivo: { borderColor: '#1E6FD9' },
  filtroText: { color: '#4a6a8a', fontWeight: 'bold', fontSize: 13 },
  filtroTextActivo: { color: '#FFFFFF' },
  mensajeBox: { backgroundColor: '#0a2a1a', borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: '#4CAF50' },
  mensajeText: { color: '#4CAF50', fontSize: 14, textAlign: 'center', fontWeight: 'bold' },
  emptyCard: { backgroundColor: '#1E3A5F', borderRadius: 16, padding: 28, alignItems: 'center', marginBottom: 16 },
  emptyEmoji: { fontSize: 32, marginBottom: 8 },
  emptyText: { fontSize: 15, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 4 },
  emptySubtext: { fontSize: 13, color: '#A8CFFF' },
  card: { backgroundColor: '#1E3A5F', borderRadius: 18, padding: 20, marginBottom: 16 },
  cardUrgente: { borderWidth: 1, borderColor: '#FC4C02' },
  cardShipped: { backgroundColor: '#1a2a1a', borderRadius: 18, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: '#2a4a2a' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  deporte: { fontSize: 11, fontWeight: 'bold', color: '#1E6FD9', letterSpacing: 1, marginBottom: 4 },
  nombre: { fontSize: 18, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 2 },
  challenge: { fontSize: 13, color: '#A8CFFF' },
  email: { fontSize: 12, color: '#4a6a8a', marginBottom: 14 },
  rightColumn: { alignItems: 'center', gap: 6 },
  kmBadge: { backgroundColor: '#0D1B2A', borderRadius: 12, padding: 10, alignItems: 'center', minWidth: 60 },
  kmNumero: { fontSize: 20, fontWeight: 'bold', color: '#FFFFFF' },
  kmLabel: { fontSize: 11, color: '#A8CFFF' },
  diasText: { fontSize: 11, color: '#A8CFFF', fontWeight: 'bold' },
  diasUrgente: { color: '#FC4C02' },
  shippedBadge: { backgroundColor: '#0a2a1a', borderRadius: 12, padding: 10, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  shippedBadgeText: { fontSize: 20 },
  sinDireccionBox: { backgroundColor: '#0D1B2A', borderRadius: 10, padding: 12, marginBottom: 14 },
  sinDireccion: { fontSize: 13, color: '#4a6a8a', fontStyle: 'italic' },
  direccionBox: { backgroundColor: '#0D1B2A', borderRadius: 12, padding: 14, marginBottom: 12 },
  direccionTitulo: { fontSize: 10, fontWeight: 'bold', color: '#1E6FD9', letterSpacing: 2, marginBottom: 8 },
  direccionNombre: { fontSize: 14, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 6 },
  direccionLinea: { fontSize: 13, color: '#A8CFFF', marginBottom: 4 },
  copiarBtn: { backgroundColor: '#0D1B2A', borderWidth: 1, borderColor: '#2a4a6a', borderRadius: 10, padding: 10, alignItems: 'center', marginBottom: 14 },
  copiarBtnText: { color: '#A8CFFF', fontSize: 13, fontWeight: 'bold' },
  label: { fontSize: 10, fontWeight: 'bold', color: '#4a6a8a', letterSpacing: 2, marginBottom: 8 },
  input: { backgroundColor: '#0D1B2A', borderRadius: 12, padding: 14, color: '#FFFFFF', fontSize: 14, borderWidth: 1, borderColor: '#2a4a6a', marginBottom: 12 },
  button: { backgroundColor: '#FC4C02', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 },
  trackingBox: { backgroundColor: '#0D1B2A', borderRadius: 10, padding: 12, marginTop: 8 },
  trackingLabel: { fontSize: 10, fontWeight: 'bold', color: '#4CAF50', letterSpacing: 2, marginBottom: 4 },
  trackingNum: { fontSize: 16, fontWeight: 'bold', color: '#FFFFFF' },
  // Evidencia admin
  evidenciaAdminBox: { backgroundColor: '#0D1B2A', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#1E6FD9' },
  evidenciaAdminLabel: { fontSize: 10, fontWeight: 'bold', color: '#1E6FD9', letterSpacing: 2, marginBottom: 8 },
  evidenciaAdminImg: { width: '100%', height: 160, borderRadius: 10 },
  evidenciaAdminImgExpandida: { height: 320 },
  evidenciaAdminTap: { color: '#4a6a8a', fontSize: 11, textAlign: 'center', marginTop: 6 },
  retoCard: { backgroundColor: '#1E3A5F', borderRadius: 16, padding: 18, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  retoTitulo: { fontSize: 16, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 4 },
  retoPrecio: { fontSize: 13, color: '#FC4C02', fontWeight: 'bold' },
  retoOferta: { fontSize: 12, color: '#FFD700', marginTop: 4 },
  editarBtn: { borderWidth: 1, borderColor: '#1E6FD9', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  editarBtnText: { color: '#1E6FD9', fontWeight: 'bold', fontSize: 13 },
  formCard: { backgroundColor: '#1E3A5F', borderRadius: 20, padding: 20 },
  formTitulo: { fontSize: 18, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 20 },
  formLabel: { fontSize: 12, color: '#A8CFFF', marginBottom: 6, marginTop: 4, fontWeight: 'bold', letterSpacing: 0.5 },
  editarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  cancelarEdicionText: { color: '#4a6a8a', fontSize: 13, fontWeight: 'bold' },
  modalidadRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  modalidadTipo: { backgroundColor: '#0D1B2A', borderRadius: 10, padding: 12, minWidth: 110 },
  modalidadTipoText: { color: '#FFFFFF', fontSize: 13, fontWeight: 'bold' },
  quitarBtn: { backgroundColor: '#2a1a1a', borderRadius: 10, padding: 12 },
  quitarBtnText: { color: '#FC4C02', fontWeight: 'bold', fontSize: 14 },
  agregarModalidadBtn: { borderWidth: 1, borderColor: '#2a4a6a', borderRadius: 10, padding: 12, alignItems: 'center', marginBottom: 16 },
  agregarModalidadText: { color: '#1E6FD9', fontWeight: 'bold', fontSize: 14 },
  crearBtn: { backgroundColor: '#FC4C02', paddingVertical: 16, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  crearBtnText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 },
  resetBtn: { borderWidth: 1, borderColor: '#2a4a6a', borderRadius: 10, padding: 12, alignItems: 'center', marginBottom: 16 },
  resetBtnText: { color: '#4a6a8a', fontSize: 13, fontWeight: 'bold' },
  checkpointCard: { backgroundColor: '#0D1B2A', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#2a4a6a' },
  checkpointHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  checkpointEmoji: { fontSize: 24 },
  checkpointNombre: { fontSize: 16, fontWeight: 'bold', color: '#FFFFFF', flex: 1 },
  kmBadgeSmall: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1E3A5F', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  kmInput: { color: '#FC4C02', fontWeight: 'bold', fontSize: 14, width: 40, textAlign: 'center' },
  kmInputLabel: { color: '#4a6a8a', fontSize: 12, marginLeft: 2 },
  fotoPreviewWrapper: { marginBottom: 8 },
  fotoPreview: { width: '100%', height: 160, borderRadius: 12, marginBottom: 8 },
  fotoChangeBtn: { borderWidth: 1, borderColor: '#2a4a6a', borderRadius: 10, padding: 10, alignItems: 'center' },
  fotoChangeBtnText: { color: '#A8CFFF', fontSize: 13, fontWeight: 'bold' },
  fotoUploadBtn: { backgroundColor: '#0D1B2A', borderWidth: 1, borderColor: '#1E6FD9', borderRadius: 10, padding: 14, alignItems: 'center', marginBottom: 0 },
  fotoUploadBtnText: { color: '#1E6FD9', fontSize: 13, fontWeight: 'bold' },
  galeriaAdminItem: { width: 100, height: 100, borderRadius: 12, marginRight: 8, position: 'relative' },
  galeriaAdminImg: { width: 100, height: 100, borderRadius: 12 },
  galeriaEliminarBtn: { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 10, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  galeriaEliminarText: { color: '#FFFFFF', fontSize: 10, fontWeight: 'bold' },
  galeriaAgregarBtn: { width: 100, height: 100, borderRadius: 12, borderWidth: 2, borderColor: '#1E6FD9', borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  galeriaAgregarText: { color: '#1E6FD9', fontWeight: 'bold', fontSize: 13 },
});
