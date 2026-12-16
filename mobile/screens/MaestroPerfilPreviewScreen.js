import React, { useState, useRef, useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Modal, TextInput, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
const {carruselPerfil}=require('../services/perfilCarruselCore');

// Laboratorio aislado: sin Supabase, Railway, notificaciones ni cambios persistidos.
const C={bg:'#0B1D2B',surface:'#152C3E',surface2:'#102637',line:'#294963',white:'#F5F8FA',muted:'#9CB4C8',orange:'#F27621',blue:'#A9CFEF'};
const stats=[{key:'navigate-outline',n:'255,5',label:'Km totales'},{key:'medal-outline',n:'3',label:'Conquistas'},{key:'flame-outline',n:'0',label:'Semanas en racha'}];
// Datos de demostración: cero escrituras y sin integración comercial.
const DEMO_AVENTURAS=Object.freeze([
 {id:'fuji',challenge:'Monte Fuji 68K',km_completados:20,distancia_total:68,porcentaje:29.4,status:'active',meta:'12 dic'},
 {id:'fin',challenge:'Fin del Mundo 103K',km_completados:71,distancia_total:103,porcentaje:68.9,status:'active',meta:null},
 {id:'santiago',challenge:'Camino de Santiago 775K',km_completados:245,distancia_total:775,porcentaje:31.6,status:'active',meta:null},
 {id:'appia',challenge:'Vía Appia 611K',km_completados:65,distancia_total:611,porcentaje:10.6,status:'active',pausado:true,meta:null},
 {id:'sanandres',challenge:'San Andrés 57K',km_completados:18,distancia_total:57,porcentaje:31.6,status:'active',pausado:true,meta:null},
]);
const fKm=n=>String(Number(n).toLocaleString('es-AR',{maximumFractionDigits:1}));
const demoLogros=[{icon:'footsteps-outline',nombre:'Primeros 10 km'},{icon:'leaf-outline',nombre:'25 kilómetros'},{icon:'flash-outline',nombre:'50 kilómetros'}];
function Fila({icon,titulo,detalle,onPress,fin='chevron-forward-outline'}){
 return <TouchableOpacity activeOpacity={0.75} onPress={onPress} style={s.fila} accessibilityRole="button">
  <View style={s.filaIcono}><Ionicons name={icon} size={20} color={C.blue}/></View>
  <View style={{flex:1}}><Text style={s.filaTitulo}>{titulo}</Text>{detalle ? <Text style={s.filaDetalle}>{detalle}</Text> : null}</View>
  <Ionicons name={fin} size={17} color={C.muted}/>
 </TouchableOpacity>;
}
function Resumen({icon,numero,label}){
 return <View style={s.stat}><Ionicons name={icon} color={C.orange} size={19}/><Text style={s.statNumero}>{numero}</Text><Text style={s.statLabel}>{label}</Text></View>;
}
export default function MaestroPerfilPreviewScreen({navigation}){
 const insets=useSafeAreaInsets();
 const [nombre,setNombre]=useState('Korva Aventuras');
 const [borradorNombre,setBorradorNombre]=useState(nombre);
 const [modalEdicion,setModalEdicion]=useState(false);
 const [expandida,setExpandida]=useState('ninguna');
 const [verNivel,setVerNivel]=useState(false);
 const [aviso,setAviso]=useState('');
 const [cantidad,setCantidad]=useState(3);
 const [retoIndex,setRetoIndex]=useState(0);
 const [anchoCarrusel,setAnchoCarrusel]=useState(0);
 const carruselRef=useRef(null);
 const aventuras=useMemo(()=>carruselPerfil(DEMO_AVENTURAS.slice(0,cantidad)),[cantidad]);
 const cambiarCantidad=(n)=>{setCantidad(n);setRetoIndex(0);carruselRef.current?.scrollTo({x:0,animated:false});};
 const abrirEditor=()=>{setBorradorNombre(nombre);setModalEdicion(true);};
 const mostrar=(mensaje)=>{setAviso(mensaje);};
 const alternar=(v)=>setExpandida(prev=>prev===v?'ninguna':v);
 if(!__DEV__)return null;
 return <View style={[s.root,{paddingTop:insets.top+8}]}>
  <ScrollView contentContainerStyle={{paddingHorizontal:18,paddingBottom:Math.max(32,insets.bottom+22)}} showsVerticalScrollIndicator={false}>
   <TouchableOpacity onPress={()=>navigation.goBack()} style={s.volver}><Ionicons name="chevron-back" size={17} color={C.muted}/><Text style={s.textoMuted}>Volver a Admin</Text></TouchableOpacity>
   <View style={s.laboratorio}><Ionicons name="flask-outline" size={14} color={C.orange}/><Text style={s.laboratorioTxt}>PERFIL · PROPUESTA DEV</Text></View>
   <Text style={s.avisoTest}>Vista de prueba con datos ficticios. El Perfil actual no cambia.</Text>
   <View style={s.cabecera}>
    <TouchableOpacity onPress={abrirEditor} accessibilityRole="button" accessibilityLabel="Editar nombre o foto" style={s.avatar}>
     <Ionicons name="person-outline" size={29} color={C.white}/>
     <View style={s.editarAvatar}><Ionicons name="pencil" size={11} color={C.white}/></View>
    </TouchableOpacity>
    <View style={{flex:1,gap:5}}>
     <Text style={s.eyebrow}>PERFIL KORVA</Text>
     <Text style={s.nombre} numberOfLines={2}>{nombre}</Text>
     <TouchableOpacity style={s.nivelLinea} onPress={()=>setVerNivel(true)}>
      <Ionicons name="shield-outline" color={C.orange} size={15}/>
      <Text style={s.nivelNombre}>Forjado en fuego</Text>
      <Ionicons name="chevron-forward" color={C.muted} size={14}/>
     </TouchableOpacity>
    </View>
   </View>
   <TouchableOpacity activeOpacity={0.8} onPress={()=>setVerNivel(true)} style={s.progressCard}>
    <View style={s.progressTitulos}><Text style={s.progressTitulo}>Próximo nivel</Text><Text style={s.progressMeta}>3 / 5 conquistas</Text></View>
    <View style={s.barra}><View style={[s.barraRelleno,{width:'60%'}]}/></View>
    <Text style={s.progressSub}>Completá 2 desafíos más para avanzar</Text>
   </TouchableOpacity>
   <View style={s.statsRow}>{stats.map(a=><Resumen key={a.label} icon={a.key} numero={a.n} label={a.label}/>)}</View>
   {/* Carrusel del Perfil actual: una tarjeta protagonista, deslizando 1–5 aventuras. */}
   <View style={s.carruselCabecera}>
    <View style={{flex:1}}>
     <Text style={s.aventuraEyebrow}>MIS DESAFÍOS</Text>
     <Text style={s.aventuraHint}>{aventuras.length} aventura{aventuras.length===1?'':'s'} en la prueba · activos primero</Text>
    </View>
    <Text style={s.carruselConteo}>{aventuras.length?retoIndex+1:0} / {aventuras.length}</Text>
   </View>
   <View style={s.demoOpciones}>
    <Text style={s.demoOpcionesLabel}>Simular:</Text>
    {[1,3,5].map(n=><TouchableOpacity key={n} onPress={()=>cambiarCantidad(n)} style={[s.demoOpcion,n===cantidad&&s.demoOpcionActiva]} accessibilityRole="button" accessibilityState={{selected:n===cantidad}}><Text style={s.demoOpcionTexto}>{n} desafíos</Text></TouchableOpacity>)}
   </View>
   <View onLayout={e=>{const w=Math.round(e.nativeEvent.layout.width);if(w>0&&w!==anchoCarrusel)setAnchoCarrusel(w);}}>
   {anchoCarrusel>0&&<ScrollView
     ref={carruselRef}
     horizontal pagingEnabled showsHorizontalScrollIndicator={false}
     onMomentumScrollEnd={e=>setRetoIndex(Math.min(aventuras.length-1,Math.max(0,Math.round(e.nativeEvent.contentOffset.x/anchoCarrusel))))}
     style={{width:anchoCarrusel}}>
    {aventuras.map((reto)=>(
     <View key={reto.id} style={{width:anchoCarrusel,paddingRight:2}}>
      <View style={s.aventura}>
       <View style={s.aventuraTop}>
        <View style={{flex:1,gap:5}}>
         <Text style={s.aventuraEyebrow}>{reto.pausado?'DESAFÍO PAUSADO':'TU AVENTURA'}</Text>
         <Text style={s.aventuraNombre} numberOfLines={2}>{reto.challenge}</Text>
        </View>
        <View style={s.aventuraPct}><Text style={s.aventuraPctTexto}>{Math.round(reto.porcentaje)}%</Text></View>
       </View>
       <View style={s.aventuraKmFila}>
        <Text style={s.aventuraKm}>{fKm(reto.km_completados)}</Text>
        <Text style={s.aventuraKmUnidad}> km</Text>
       </View>
       <Text style={[s.aventuraNota,{marginBottom:11}]}>de {fKm(reto.distancia_total)} km</Text>
       <View style={s.barra}><View style={[s.barraRelleno,{width:Math.max(0,Math.min(100,reto.porcentaje))+'%'}]}/></View>
       <View style={s.aventuraInfo}>
        <Text style={s.aventuraNota}>{reto.pausado?'Aventura en pausa':'A tu ritmo'}</Text>
        {reto.meta?<Text style={s.aventuraNota}>Meta: {reto.meta}</Text>:<Text style={s.aventuraNota}>Sin fecha límite</Text>}
       </View>
       <View style={s.aventuraAcciones}>
        <TouchableOpacity style={s.aventuraAccion} onPress={()=>mostrar('En producción abre el recorrido de '+reto.challenge+'. La prueba no modifica datos.')} accessibilityRole="button">
         <Ionicons name="map-outline" color={C.blue} size={20}/><Text style={s.aventuraAccionTxt}>Ver ruta</Text><Ionicons name="chevron-forward" color={C.muted} size={16}/>
        </TouchableOpacity>
        <TouchableOpacity style={s.aventuraAccion} onPress={()=>mostrar('En producción comparte el progreso de '+reto.challenge+'.')} accessibilityRole="button">
         <Ionicons name="share-outline" color={C.blue} size={20}/><Text style={s.aventuraAccionTxt}>Compartir progreso</Text><Ionicons name="chevron-forward" color={C.muted} size={16}/>
        </TouchableOpacity>
       </View>
       <TouchableOpacity onPress={()=>alternar('detalleReto:'+reto.id)} style={s.aventuraMas} accessibilityRole="button" accessibilityState={{expanded:expandida==='detalleReto:'+reto.id}}>
        <Text style={s.aventuraMasTxt}>Opciones y documentos</Text>
        <Ionicons name={expandida==='detalleReto:'+reto.id?'chevron-up-outline':'chevron-down-outline'} color={C.muted} size={17}/>
       </TouchableOpacity>
       {expandida==='detalleReto:'+reto.id&&<View style={s.aventuraMasAbierto}>
        <Text style={s.textoMuted}>Historia · Dorsal · {reto.pausado?'Reanudar':'Pausar'} aventura</Text>
        <Text style={s.textoMuted}>En la versión final se conservan los controles originales.</Text>
       </View>}
      </View>
     </View>
    ))}
   </ScrollView>}
   </View>
   {aventuras.length>1&&<View style={s.carruselPuntos}>
    {aventuras.map((reto,i)=><TouchableOpacity key={reto.id} accessibilityLabel={'Ver '+reto.challenge} onPress={()=>{setRetoIndex(i);carruselRef.current?.scrollTo({x:i*anchoCarrusel,animated:true});}} style={[s.carruselPunto,i===retoIndex&&s.carruselPuntoActivo]}/>)}
   </View>}
   <Text style={s.aventuraPie}>Las conquistas terminadas no llenan este carrusel: van al medallero.</Text>
   <View style={s.doble}>
    <TouchableOpacity style={s.atajo} onPress={()=>mostrar('En la app real abre KorvaMundi. Esta es una maqueta aislada.')}><Ionicons name="globe-outline" color={C.orange} size={24}/><Text style={s.atajoTitulo}>KorvaMundi</Text><Text style={s.atajoSub}>Tus destinos</Text><Ionicons name="chevron-forward" color={C.muted} size={15} style={s.atajoArrow}/></TouchableOpacity>
    <TouchableOpacity style={s.atajo} onPress={()=>navigation.navigate('MaestroMedalleroReal')}><Ionicons name="medal-outline" color={C.orange} size={24}/><Text style={s.atajoTitulo}>Mi medallero</Text><Text style={s.atajoSub}>Tus conquistas</Text><Ionicons name="chevron-forward" color={C.muted} size={15} style={s.atajoArrow}/></TouchableOpacity>
   </View>
   <Text style={s.seccion}>Tu trayectoria</Text>
   <Fila icon="trophy-outline" titulo="Mis logros" detalle="13 reconocimientos · próximo: 500 km" onPress={()=>alternar('logros')} fin={expandida==='logros'?'chevron-up-outline':'chevron-down-outline'}/>
   {expandida==='logros' && <View style={s.detalleExpandido}><View style={s.logrosRow}>{demoLogros.map(l=><View key={l.nombre} style={s.logroMini}><Ionicons name={l.icon} size={23} color={C.orange}/><Text style={s.logroNombre}>{l.nombre}</Text></View>)}</View><Text style={s.textoMuted}>Faltan 244,5 km para el próximo logro de distancia.</Text></View>}
   <Fila icon="flame-outline" titulo="Constancia" detalle="0 semanas en racha · tus semanas activas" onPress={()=>alternar('racha')} fin={expandida==='racha'?'chevron-up-outline':'chevron-down-outline'}/>
   {expandida==='racha'&&<View style={s.detalleExpandido}><Text style={s.textoMuted}>Las rachas siguen siendo semanales, sin exigir actividad diaria. Las semanas activas se calculan con el motor existente.</Text></View>}
   <Text style={s.seccion}>Tu actividad y comunidad</Text>
   <Fila icon="footsteps-outline" titulo="Tus actividades" detalle="Última actividad · 6,02 km · Garmin" onPress={()=>alternar('actividades')} fin={expandida==='actividades'?'chevron-up-outline':'chevron-down-outline'}/>
   {expandida==='actividades'&&<View style={s.detalleExpandido}><Text style={s.textoMuted}>Running · 10 dic 2026 · 6,02 km</Text><Text style={s.textoMuted}>En el Perfil real se conserva el acceso al historial completo.</Text></View>}
   <Fila icon="people-outline" titulo="Mis grupos" detalle="Korva test · ver y gestionar" onPress={()=>alternar('grupos')} fin={expandida==='grupos'?'chevron-up-outline':'chevron-down-outline'}/>
   {expandida==='grupos'&&<View style={s.detalleExpandido}><Text style={s.textoMuted}>Código de invitación, compartir y salir del grupo aparecen al abrirlo, no ocupan espacio permanente.</Text></View>}
   <Text style={s.seccion}>Mi cuenta</Text>
   <Fila icon="person-circle-outline" titulo="Datos de mi perfil" detalle="Nombre y foto" onPress={abrirEditor}/>
   <Fila icon="cube-outline" titulo="Dirección de envío" detalle="Consultar o editar datos de entrega" onPress={()=>alternar('direccion')} fin={expandida==='direccion'?'chevron-up-outline':'chevron-down-outline'}/>
   {expandida==='direccion'&&<View style={s.detalleExpandido}><Text style={s.textoMuted}>El formulario y los datos reales siguen en el Perfil original. Esta maqueta no almacena direcciones.</Text></View>}
   <Fila icon="watch-outline" titulo="Conexiones" detalle="Strava, Garmin y servicios de actividad" onPress={()=>alternar('conexiones')} fin={expandida==='conexiones'?'chevron-up-outline':'chevron-down-outline'}/>
   {expandida==='conexiones'&&<View style={s.detalleExpandido}><Text style={s.textoMuted}>Las conexiones mantienen sus controles actuales. No conectamos ni desconectamos nada desde esta prueba.</Text></View>}
   <View style={s.pie}>
    <TouchableOpacity onPress={()=>mostrar('Términos y privacidad: conservar el acceso existente.')} style={s.pieFila}><Text style={s.pieText}>Términos y privacidad</Text></TouchableOpacity>
    <TouchableOpacity onPress={()=>mostrar('La acción Cerrar sesión continúa en el Perfil original.')} style={s.pieFila}><Text style={s.pieText}>Cerrar sesión</Text></TouchableOpacity>
    <TouchableOpacity onPress={()=>mostrar('Eliminar cuenta: se conserva en la aplicación real, sin habilitarse en el laboratorio.')} style={s.pieFila}><Text style={[s.pieText,{color:'#FA5D5D'}]}>Eliminar cuenta</Text></TouchableOpacity>
   </View>
   {aviso? <TouchableOpacity onPress={()=>setAviso('')} style={s.notice}><Ionicons name="information-circle-outline" size={16} color={C.orange}/><Text style={[s.textoMuted,{flex:1}]}>{aviso}</Text><Ionicons name="close" size={16} color={C.muted}/></TouchableOpacity>:null}
  </ScrollView>
  <Modal visible={modalEdicion} transparent animationType="fade" onRequestClose={()=>setModalEdicion(false)}>
   <View style={s.modalFondo}><View style={s.modalCaja}><Text style={s.modalTitulo}>Editar perfil · prueba</Text><Text style={s.textoMuted}>Cambiar el nombre afecta solo a esta vista de laboratorio.</Text>
    <TextInput value={borradorNombre} onChangeText={setBorradorNombre} placeholder="Nombre visible" placeholderTextColor={C.muted} style={s.input}/>
    <TouchableOpacity onPress={()=>mostrar('Cambiar foto se integrará con el editor actual; aquí no abre la galería.')} style={s.modalOpcion}><Ionicons name="camera-outline" color={C.blue} size={19}/><Text style={s.atajoTitulo}>Cambiar foto (solo referencia)</Text></TouchableOpacity>
    <View style={s.modalBotones}><TouchableOpacity onPress={()=>setModalEdicion(false)} style={s.modalSec}><Text style={s.textoMuted}>Cancelar</Text></TouchableOpacity><TouchableOpacity onPress={()=>{if(!borradorNombre.trim())return Alert.alert('Nombre requerido');setNombre(borradorNombre.trim());setModalEdicion(false);}} style={s.modalPrim}><Text style={{color:'#fff',fontWeight:'800'}}>Guardar vista</Text></TouchableOpacity></View>
   </View></View>
  </Modal>
  <Modal visible={verNivel} transparent animationType="slide" onRequestClose={()=>setVerNivel(false)}>
   <View style={s.modalFondo}><View style={s.modalCaja}><Text style={s.modalTitulo}>Tu progresión Korva</Text><Text style={s.textoMuted}>Forjado en fuego · nivel actual</Text><View style={[s.barra,{marginVertical:20}]}><View style={[s.barraRelleno,{width:'60%'}]}/></View><Text style={s.progressSub}>3 conquistas logradas · 2 para el siguiente nivel</Text><Text style={[s.textoMuted,{marginTop:12}]}>Se mantienen los niveles y sus reglas existentes. Solo se modifica su presentación.</Text><TouchableOpacity onPress={()=>setVerNivel(false)} style={[s.modalPrim,{marginTop:20,alignItems:'center'}]}><Text style={{color:'#fff',fontWeight:'800'}}>Cerrar</Text></TouchableOpacity></View></View>
  </Modal>
 </View>;
}
const s=StyleSheet.create({
 root:{flex:1,backgroundColor:C.bg},volver:{flexDirection:'row',alignItems:'center',gap:5,paddingVertical:10},
 laboratorio:{flexDirection:'row',alignItems:'center',gap:7,marginTop:8},laboratorioTxt:{fontSize:11,fontWeight:'800',color:C.orange,letterSpacing:1.2},
 avisoTest:{color:C.muted,fontSize:12,marginTop:5,marginBottom:20},
 cabecera:{flexDirection:'row',alignItems:'center',gap:15,marginBottom:18},
 avatar:{height:74,width:74,borderRadius:37,borderWidth:2,borderColor:C.orange,backgroundColor:'#29475C',justifyContent:'center',alignItems:'center'},
 editarAvatar:{position:'absolute',right:-3,bottom:-3,width:26,height:26,borderRadius:13,alignItems:'center',justifyContent:'center',backgroundColor:'#244D70',borderWidth:2,borderColor:C.bg},
 eyebrow:{color:'#FAA776',fontSize:10,fontWeight:'900',letterSpacing:2},
 nombre:{fontSize:22,color:C.white,fontWeight:'800'},nivelLinea:{flexDirection:'row',gap:6,alignItems:'center',alignSelf:'flex-start'},
 nivelNombre:{color:'#CCDCE8',fontSize:13,fontWeight:'700'},
 progressCard:{backgroundColor:C.surface,borderRadius:15,padding:15,marginBottom:14},
 progressTitulos:{flexDirection:'row',justifyContent:'space-between',marginBottom:11},
 progressTitulo:{color:C.white,fontSize:13,fontWeight:'700'},progressMeta:{color:'#F7AA75',fontSize:12,fontWeight:'800'},
 barra:{height:6,borderRadius:6,backgroundColor:'#365367',overflow:'hidden'},
 barraRelleno:{height:'100%',backgroundColor:C.orange,borderRadius:6},
 progressSub:{color:C.muted,fontSize:12,marginTop:9},
 statsRow:{flexDirection:'row',gap:8,marginBottom:16},stat:{flex:1,borderWidth:1,borderColor:'#2B5270',borderRadius:14,backgroundColor:C.surface,paddingVertical:15,paddingHorizontal:3,alignItems:'center',gap:6},
 statNumero:{color:C.white,fontSize:23,fontWeight:'800'},statLabel:{color:'#AFC7D8',fontSize:10,textAlign:'center',paddingHorizontal:1},
 doble:{flexDirection:'row',gap:10},atajo:{flex:1,backgroundColor:C.surface,borderRadius:15,padding:16,minHeight:116,gap:7},
 atajoTitulo:{color:C.white,fontSize:14,fontWeight:'800'},atajoSub:{color:C.muted,fontSize:12},atajoArrow:{position:'absolute',right:11,top:16},
 carruselCabecera:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:1,marginBottom:10},
 aventuraHint:{color:C.muted,fontSize:12,marginTop:4},
 carruselConteo:{color:C.muted,fontSize:13,fontWeight:'700'},
 demoOpciones:{flexDirection:'row',alignItems:'center',gap:7,marginBottom:13,flexWrap:'wrap'},
 demoOpcionesLabel:{color:'#B2C5D2',fontSize:11,marginRight:1},
 demoOpcion:{paddingHorizontal:10,paddingVertical:8,borderWidth:1,borderColor:'#35536A',borderRadius:9},
 demoOpcionActiva:{backgroundColor:'#A8501D',borderColor:'#DA7132'},
 demoOpcionTexto:{color:C.white,fontWeight:'700',fontSize:11},
 carruselPuntos:{flexDirection:'row',gap:8,alignItems:'center',justifyContent:'center',marginTop:1,marginBottom:15},
 carruselPunto:{width:7,height:7,borderRadius:4,backgroundColor:'#476478'},
 carruselPuntoActivo:{width:20,backgroundColor:C.orange},
 aventuraPie:{color:C.muted,fontSize:11,marginBottom:17,textAlign:'center'},
 aventura:{backgroundColor:'#182F43',borderRadius:20,borderWidth:1,borderColor:'#2B526F',padding:19,marginBottom:15},
 aventuraTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 aventuraEyebrow:{fontSize:11,color:'#F8A46F',letterSpacing:2.2,fontWeight:'900'},
 aventuraNombre:{color:C.white,fontSize:23,fontWeight:'800'},
 aventuraPct:{backgroundColor:'#071A29',borderRadius:24,paddingHorizontal:14,paddingVertical:8},
 aventuraPctTexto:{color:C.orange,fontSize:17,fontWeight:'900'},
 aventuraKmFila:{flexDirection:'row',alignItems:'baseline',marginTop:15,marginBottom:10},
 aventuraKm:{fontSize:52,fontWeight:'900',color:C.white},
 aventuraKmUnidad:{color:'#A8C6E5',fontSize:18,fontWeight:'800'},
 aventuraKmRestante:{color:C.muted,fontSize:14,marginLeft:6},
 aventuraInfo:{flexDirection:'row',justifyContent:'space-between',marginTop:10,marginBottom:15},
 aventuraNota:{color:'#A9C3D6',fontSize:12,fontWeight:'600'},
 aventuraAcciones:{gap:9},
 aventuraAccion:{flexDirection:'row',alignItems:'center',gap:12,borderColor:'#285573',borderWidth:1,borderRadius:13,
  backgroundColor:'#0A1E2D',padding:14},
 aventuraAccionTxt:{color:C.blue,fontSize:15,fontWeight:'800',flex:1},
 aventuraMas:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingTop:18,paddingBottom:2},
 aventuraMasTxt:{color:C.muted,fontSize:13,fontWeight:'700'},
 aventuraMasAbierto:{marginTop:12,gap:8,padding:12,backgroundColor:'#0E2638',borderRadius:10},
 seccion:{color:C.white,fontSize:17,fontWeight:'800',marginTop:26,marginBottom:10},
 fila:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:14,borderBottomWidth:1,borderColor:'#28435A'},
 filaIcono:{height:33,width:33,borderRadius:10,backgroundColor:'#19374A',alignItems:'center',justifyContent:'center'},
 filaTitulo:{color:C.white,fontSize:14,fontWeight:'700'},filaDetalle:{color:C.muted,fontSize:12,marginTop:4},
 detalleExpandido:{backgroundColor:C.surface2,padding:14,borderRadius:12,gap:12,marginVertical:8},
 logrosRow:{flexDirection:'row',gap:8},logroMini:{flex:1,alignItems:'center',backgroundColor:C.surface,padding:9,borderRadius:10,gap:7},
 logroNombre:{color:C.muted,fontSize:10,textAlign:'center'},
 textoMuted:{fontSize:12,color:C.muted},
 pie:{marginTop:30,gap:9},pieFila:{backgroundColor:C.surface2,borderColor:'#283E4D',borderWidth:1,borderRadius:12,paddingVertical:15,alignItems:'center'},
 pieText:{color:C.muted,fontSize:14,fontWeight:'700'},
 notice:{flexDirection:'row',gap:7,backgroundColor:C.surface,borderRadius:9,padding:11,marginTop:15,alignItems:'center'},
 modalFondo:{flex:1,backgroundColor:'#000B',justifyContent:'center',padding:23},
 modalCaja:{backgroundColor:'#173043',borderRadius:20,padding:21},
 modalTitulo:{fontSize:21,color:C.white,fontWeight:'800',marginBottom:12},
 input:{borderWidth:1,borderColor:'#49718C',color:C.white,fontSize:16,marginTop:19,padding:13,borderRadius:10},
 modalOpcion:{flexDirection:'row',alignItems:'center',gap:12,marginVertical:18,paddingVertical:10},
 modalBotones:{flexDirection:'row',justifyContent:'flex-end',gap:10},
 modalSec:{padding:12},modalPrim:{backgroundColor:C.orange,borderRadius:10,paddingHorizontal:18,paddingVertical:12}
});
