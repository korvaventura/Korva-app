import React,{useCallback,useState} from 'react';
import {ActivityIndicator,Image,RefreshControl,ScrollView,Text,TouchableOpacity,View,StyleSheet} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {supabase} from '../supabase';
const {medalleroDesdeRetos,organizarRetos}=require('../services/coleccionKorvaCore');
const C={fondo:'#0B1D2B',tarjeta:'#172E40',texto:'#F3F7FB',muted:'#A9BFCC',naranja:'#F47725'};
/**
 * DEV exclusivamente: lee inscripciones propias, sin escribir en Supabase.
 * La consulta replica campos ya utilizados por PerfilScreen, sin nuevas columnas.
 * No considera una compra, un envío o un 100% provisional como conquista.
 */
export default function MaestroMedalleroRealScreen({navigation}){
 const inset=useSafeAreaInsets();
 const [inscripciones,setInscripciones]=useState([]);
 const [cargando,setCargando]=useState(true);
 const [error,setError]=useState('');
 const [refreshing,setRefreshing]=useState(false);
 const cargar=useCallback(async()=>{
  if(!__DEV__)return;
  setError('');
  try{
   const {data:{session},error:authError}=await supabase.auth.getSession();
   if(authError)throw authError;
   if(!session?.user?.id){setError('Iniciá sesión para consultar tus conquistas.');setInscripciones([]);return;}
   const {data,error:consultaError}=await supabase.from('user_challenges')
    .select('id, challenge_id, numero_bib, status, completed_at, km_completed, challenges(title, total_distance_km)')
    .eq('user_id',session.user.id)
    .in('status',['active','pending','completed','shipped','cargado']);
   if(consultaError)throw consultaError;
   setInscripciones(Array.isArray(data)?data:[]);
  }catch(e){setError('No se pudieron cargar tus conquistas.');}
  finally{setCargando(false);setRefreshing(false);}
 },[]);
 useFocusEffect(useCallback(()=>{cargar();},[cargar]));
 const grupos=organizarRetos(inscripciones);
 const medallas=medalleroDesdeRetos(inscripciones);
 if(!__DEV__)return null;
 return <View style={[s.raiz,{paddingTop:inset.top+8}]}>
  <ScrollView contentContainerStyle={{padding:19,paddingBottom:Math.max(inset.bottom+28,36)}} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>{setRefreshing(true);cargar();}} tintColor={C.naranja}/>}>
   <TouchableOpacity onPress={()=>navigation.goBack()} style={s.volver}><Ionicons name="chevron-back" color={C.muted} size={18}/><Text style={s.secundario}>Volver</Text></TouchableOpacity>
   <Text style={s.tag}>MEDALLERO · LECTURA DEV</Text>
   <Text style={s.titulo}>Mis conquistas</Text>
   <Text style={s.descripcion}>Solo desafíos completados oficialmente. Datos de tu propia cuenta, sin cambios en la base.</Text>
   {cargando?<ActivityIndicator size="large" color={C.naranja} style={{marginTop:34}}/>:error?<View style={s.bloque}><Text style={s.secundario}>{error}</Text><TouchableOpacity onPress={cargar}><Text style={s.accion}>Reintentar</Text></TouchableOpacity></View>:<>
    <View style={s.cifras}><View><Text style={s.numero}>{medallas.length}</Text><Text style={s.secundario}>Conquistas</Text></View><View><Text style={s.numero}>{grupos.enCurso.length+grupos.pausados.length}</Text><Text style={s.secundario}>En desarrollo</Text></View></View>
    {medallas.length===0?<View style={s.bloque}><Ionicons name="medal-outline" size={42} color={C.naranja}/><Text style={s.nombre}>Tu colección empieza con tu primera conquista</Text><Text style={s.secundario}>Las medallas aparecen cuando el motor confirma el desafío como completado.</Text></View>:
     <View style={s.coleccion}>{medallas.map(m=><View key={m.key} style={s.medalla}>
      {m.imagen?<Image source={{uri:m.imagen}} style={s.imagen} resizeMode="contain"/>:<View style={s.placeholder}><Ionicons name="medal-outline" size={45} color={C.naranja}/></View>}
      <Text style={s.nombre} numberOfLines={2}>{m.nombre}</Text>
      <Text style={s.secundario}>{m.fecha?new Date(m.fecha).toLocaleDateString('es-AR'):'Conquista registrada'}</Text>
      {m.bib!=null?<Text style={s.bib}>Dorsal #{m.bib}</Text>:null}
     </View>)}</View>}
    <Text style={s.nota}>La entrega física se consulta por separado. No modifica la conquista digital.</Text>
   </>}
  </ScrollView>
 </View>;
}
const s=StyleSheet.create({
 raiz:{flex:1,backgroundColor:C.fondo},volver:{flexDirection:'row',alignItems:'center',gap:6,paddingBottom:18},
 tag:{fontSize:11,letterSpacing:1.5,fontWeight:'900',color:C.naranja},
 titulo:{fontSize:28,fontWeight:'900',color:C.texto,marginTop:7},
 descripcion:{fontSize:13,color:C.muted,lineHeight:21,marginTop:7},
 cifras:{flexDirection:'row',backgroundColor:C.tarjeta,padding:19,borderRadius:16,justifyContent:'space-around',marginTop:24,marginBottom:18},
 numero:{fontSize:30,fontWeight:'900',color:C.texto,textAlign:'center'},
 secundario:{color:C.muted,fontSize:12,marginTop:4},
 coleccion:{flexDirection:'row',flexWrap:'wrap',gap:10,marginTop:8},
 medalla:{backgroundColor:C.tarjeta,width:'48%',borderRadius:16,padding:13,alignItems:'center',gap:7,minHeight:186},
 placeholder:{width:79,height:79,borderRadius:40,backgroundColor:'#213D50',alignItems:'center',justifyContent:'center'},
 imagen:{width:87,height:87},nombre:{color:C.texto,fontWeight:'800',fontSize:14,textAlign:'center'},
 bib:{color:'#F6AB78',fontSize:11,fontWeight:'700'},
 nota:{color:C.muted,fontSize:12,lineHeight:18,marginTop:20,textAlign:'center'},
 bloque:{backgroundColor:C.tarjeta,padding:23,borderRadius:16,gap:10,alignItems:'center',marginTop:28},
 accion:{color:C.naranja,fontWeight:'800',marginTop:10}
});
