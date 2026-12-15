import React,{useState,useEffect} from 'react';
import {View,Text,TextInput,TouchableOpacity,ScrollView,StyleSheet,Share,Alert} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
const {PLANTILLAS,PILOTOS,cpVacio,nuevoBorrador,validarBorrador,exportarManifiesto}=require('../services/desafios/maestroCore');
const KEY='korva:maestro:dev:borrador:v1';
// El piloto nuevo se reconoce desde el ZIP instalado; no requiere crear una pantalla por desafío.
const obtenerPilotoInstalado=()=>{try{const d=require('../services/mapa3d/pruebaMaestroDatos');return d?.escena?.distanciaKm>0?d:null;}catch{return null;}};
const Button=({title,onPress,primary=false,disabled=false})=><TouchableOpacity disabled={disabled} onPress={onPress} style={[s.button,primary&&s.primary,disabled&&{opacity:.45}]}><Text style={s.btnText}>{title}</Text></TouchableOpacity>;
const Campo=({label,value,onChangeText,multi=false,keyboardType='default'})=><View style={{gap:3}}><Text style={s.label}>{label}</Text><TextInput value={String(value??'')} onChangeText={onChangeText} multiline={multi} keyboardType={keyboardType} autoCapitalize="none" style={[s.input,multi&&{minHeight:75,textAlignVertical:'top'}]} placeholderTextColor="#8498a6"/></View>;
export default function MaestroDesafiosScreen({navigation}){
 const insets=useSafeAreaInsets(),[tab,setTab]=useState('pilotos'),[b,setB]=useState(nuevoBorrador),[mensaje,setMensaje]=useState(''),[revisar,setRevisar]=useState(false),[cargado,setCargado]=useState(false);
 useEffect(()=>{let activo=true;AsyncStorage.getItem(KEY).then(raw=>{if(!activo)return;if(raw){const d=JSON.parse(raw);if(d.version===1&&Array.isArray(d.checkpoints)&&d.checkpoints.length>=2&&PLANTILLAS[d.plantilla])setB(d)}}).catch(()=>{if(activo)setMensaje('No se pudo leer el borrador local.')}).finally(()=>{if(activo)setCargado(true)});return()=>{activo=false}},[]);
 const set=(k,v)=>{setB(d=>({...d,[k]:v}));setMensaje('');};
 const cp=(i,k,v)=>{setB(d=>({...d,checkpoints:d.checkpoints.map((h,j)=>i===j?{...h,[k]:v}:h)}));setMensaje('');};
 const guardar=async()=>{try{await AsyncStorage.setItem(KEY,JSON.stringify(b));setMensaje('Borrador guardado en este dispositivo.')}catch(e){setMensaje('No se pudo guardar: '+e.message)}};
 const exportar=async()=>{setRevisar(true);try{const m=exportarManifiesto(b);await Share.share({message:JSON.stringify(m,null,2),title:m.clave+' · manifiesto Korva'});setMensaje('Manifiesto preparado para el compilador. No se publicó nada.')}catch(e){setMensaje(e.message)}};
 const pilotoInstalado=obtenerPilotoInstalado();
 const nombrePiloto=pilotoInstalado?.escena?.presentacion?.titulo||pilotoInstalado?.escena?.nombre||'Piloto del Maestro';
 const errores=validarBorrador(b),fantasia=b.plantilla==='fantasia';
 if(!__DEV__)return null;
 return <View style={[s.root,{paddingTop:insets.top+8,paddingBottom:insets.bottom+8}]}>
 <View style={s.header}><Button title="‹ Volver" onPress={()=>navigation.goBack()}/><Text style={s.title}>Maestro de desafíos</Text></View>
 <Text style={s.muted}>Laboratorio Admin · sin datos ni publicaciones reales</Text>
 <View style={s.row}><Button title="Pilotos" primary={tab==='pilotos'} onPress={()=>setTab('pilotos')}/><Button title="Crear borrador" primary={tab==='crear'} onPress={()=>setTab('crear')}/><Button title="Visor 3D" onPress={()=>navigation.navigate('MaestroVista')}/></View>
 <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:12,paddingBottom:24}}>
 {tab==='pilotos'?<>
 <Text style={s.section}>Pilotos 2027</Text>
 {pilotoInstalado&&<TouchableOpacity onPress={()=>navigation.navigate('MaestroVista')} style={[s.card,{borderColor:'#e86400',borderWidth:2}]}><Text style={s.heading}>🏅 {nombrePiloto} · {pilotoInstalado.escena.distanciaKm} km</Text><Text style={s.orange}>Abrir mapa 3D del ZIP instalado ›</Text><Text style={s.muted}>Piloto DEV · no guarda progreso ni publica.</Text></TouchableOpacity>}
 {!pilotoInstalado&&<Text style={s.muted}>No hay un ZIP nuevo del Maestro instalado. Los siguientes son pilotos anteriores.</Text>}
 {PILOTOS.map(([nombre,km,ruta,estilo])=><TouchableOpacity key={ruta} onPress={()=>navigation.navigate(ruta)} style={s.card}><View style={s.split}><Text style={s.heading}>{nombre}</Text><Text style={s.orange}>{km} km ›</Text></View><Text style={s.muted}>{estilo} · abrir prueba local existente</Text></TouchableOpacity>)}
 <Text style={s.muted}>Los ZIP de cada piloto deben estar instalados. Islandia se conserva aparte por su progreso gratuito y conversión a medallas.</Text>
 </>:!cargado?<Text style={s.muted}>Cargando borrador…</Text>:<>
 <Text style={s.section}>1. Identidad y estilo</Text>
 <View style={s.row}>{Object.keys(PLANTILLAS).map(p=><Button key={p} title={p} primary={b.plantilla===p} onPress={()=>set('plantilla',p)}/>)}</View>
 <Campo label="Clave interna (ej. nueva_ruta)" value={b.clave} onChangeText={v=>set('clave',v)}/><Campo label="Nombre del desafío" value={b.nombre} onChangeText={v=>set('nombre',v)}/><Campo label="País o universo" value={b.pais} onChangeText={v=>set('pais',v)}/><Campo label="Distancia virtual (km)" keyboardType="decimal-pad" value={b.distanciaKm} onChangeText={v=>set('distanciaKm',v)}/>
 <Text style={s.section}>2. Procedencia del recorrido</Text>
 {fantasia?<Text style={s.muted}>Modo ficción: historias originales. Requiere una escena 3D diseñada y horneada aparte; no se descarga un DEM real.</Text>:<>
 <Campo label="URL de la traza GPX / GeoJSON" value={b.fuente} onChangeText={v=>set('fuente',v)}/><Campo label="Licencia / permiso de uso de la fuente" value={b.licencia} onChangeText={v=>set('licencia',v)}/><Button title={b.trazaRevisada?'✓ Revisada por Admin':'Marcar traza revisada'} primary={b.trazaRevisada} onPress={()=>set('trazaRevisada',!b.trazaRevisada)}/><Text style={s.muted}>La comprobación geométrica y del DEM se realiza al compilar. Revisar no equivale a tener permiso comercial.</Text></>}
 <Text style={s.section}>3. Checkpoints</Text>
 {b.checkpoints.map((h,i)=><View key={i} style={s.card}>
 <View style={s.split}><Text style={s.heading}>{i===0?'Inicio':i===b.checkpoints.length-1?'Meta':'Hito '+i}</Text>{i>0&&i<b.checkpoints.length-1&&<Button title="Quitar" onPress={()=>setB(d=>({...d,checkpoints:d.checkpoints.filter((_,j)=>j!==i)}))}/>}</View>
 <Campo label="Clave" value={h.id} onChangeText={v=>cp(i,'id',v)}/><Campo label="Nombre" value={h.nombre} onChangeText={v=>cp(i,'nombre',v)}/><Campo label="Km acumulado" value={h.km} keyboardType="decimal-pad" onChangeText={v=>cp(i,'km',v)}/>
 {!fantasia&&<><Campo label="Latitud" value={h.lat} onChangeText={v=>cp(i,'lat',v)}/><Campo label="Longitud" value={h.lon} onChangeText={v=>cp(i,'lon',v)}/><Campo label="URL de fuente histórica/geográfica" value={h.fuente} onChangeText={v=>cp(i,'fuente',v)}/><Button title={h.ficcion?'✓ Incluye ficción identificada':'Marcar ficción identificada'} onPress={()=>cp(i,'ficcion',!h.ficcion)} primary={h.ficcion}/></>}
 <Campo label="Pista antes de desbloquear" value={h.pista} onChangeText={v=>cp(i,'pista',v)}/><Campo label="Historia al conquistar el hito" value={h.desc} multi onChangeText={v=>cp(i,'desc',v)}/>
 </View>)}
 <Button title="+ Agregar checkpoint antes de meta" disabled={b.checkpoints.length>=100} onPress={()=>setB(d=>({...d,checkpoints:[...d.checkpoints.slice(0,-1),cpVacio(),d.checkpoints.at(-1)]}))}/>
 <Text style={s.section}>4. Validar y exportar</Text>
 <Text style={s.muted}>{errores.length?errores.length+' observaciones pendientes':'✓ Manifiesto válido para el siguiente paso'}</Text>
 {revisar&&errores.map((e,i)=><Text key={i} style={s.error}>• {e}</Text>)}
 <View style={s.row}><Button title="Validar" onPress={()=>setRevisar(true)}/><Button title="Guardar borrador" onPress={guardar}/><Button title="Compartir JSON" primary disabled={errores.length>0} onPress={exportar}/></View>
 <Button title="Nuevo borrador" onPress={()=>Alert.alert('Reiniciar borrador','Se reemplaza el borrador actual en pantalla.',[{text:'Cancelar',style:'cancel'},{text:'Reiniciar',onPress:()=>{setB(nuevoBorrador());setMensaje('');setRevisar(false)}}])}/>
 {!!mensaje&&<Text style={s.muted}>{mensaje}</Text>}
 </>}
 </ScrollView></View>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#0a1a26',paddingHorizontal:12},header:{flexDirection:'row',alignItems:'center',gap:10},title:{fontSize:20,fontWeight:'800',color:'#fff',flex:1},muted:{color:'#a8bdc9',fontSize:13,lineHeight:19},row:{flexDirection:'row',flexWrap:'wrap',gap:7,marginVertical:8},button:{borderRadius:8,padding:10,backgroundColor:'#294351'},primary:{backgroundColor:'#cb5300'},btnText:{fontWeight:'700',color:'#fff',fontSize:13},section:{fontSize:17,color:'#fff',fontWeight:'800',marginTop:6},card:{backgroundColor:'#122837',borderColor:'#294351',borderWidth:1,padding:12,borderRadius:12,gap:9},split:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:6},heading:{color:'#fff',fontSize:15,fontWeight:'700',flex:1},orange:{color:'#ff9b54',fontWeight:'700'},label:{color:'#c6d3db',fontSize:12},input:{backgroundColor:'#132b3a',color:'#fff',borderColor:'#375363',borderWidth:1,borderRadius:8,padding:10,fontSize:15},error:{color:'#ffb5a8',fontSize:13}});
