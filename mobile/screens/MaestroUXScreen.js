import React,{useMemo,useState} from 'react';
import {View,Text,ScrollView,TouchableOpacity,StyleSheet} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
const {organizarRetos,medalleroDesdeRetos}=require('../services/coleccionKorvaCore');
const orange='#F36A13',bg='#071B28',surface='#122C3C',muted='#A7BAC5';
const ejemplos=['Fin del Mundo','Monte Fuji','San Andrés','Dubrovnik','Camino de Santiago','Vía Appia','Santorini','Capadocia','El Chaltén','Aconcagua','Dolomitas','Salar de Uyuni','Islandia Norte','Islandia Sur','Noruega','Finlandia','Medellín','Machu Picchu','Mykonos','Capadocia II'];
const fkm=n=>Number(n).toFixed(n<10?1:0).replace('.',',');
const dataset=n=>Array.from({length:n},(_,i)=>{
 const grupo=i%5;const estado=grupo===0?'completed':grupo===1?'pending':'active';
 const objetivo=[103,68,57,19.4,775,611,11,119][i%8];
 const porc=estado==='completed'?100:estado==='pending'?0:Math.min(93,(i*19+24)%100);
 return {id:'demo_'+i,challenge_id:'demo_'+i,challenge:ejemplos[i%ejemplos.length],status:estado,pending:estado==='pending',
  pausado:estado==='active'&&grupo===4,porcentaje:porc,km_completados:objetivo*porc/100,distancia_total:objetivo,
  completed_at:estado==='completed'?new Date(Date.UTC(2026,10,28-i)).toISOString():null,numero_bib:estado==='completed'?101+i:null,
  envio_estado:estado==='completed'?(i%2?'despachado':'pendiente'):null};
});
const etiquetas={enCurso:'En curso',pausados:'Pausados',completados:'Completados',pendientes:'Pendientes'};
export default function MaestroUXScreen({navigation}){
 const inset=useSafeAreaInsets(),[cantidad,setCantidad]=useState(15),[vista,setVista]=useState('retos'),[filtro,setFiltro]=useState('enCurso');
 const datos=useMemo(()=>dataset(cantidad),[cantidad]);
 const grupos=useMemo(()=>organizarRetos(datos),[datos]);
 const medallas=useMemo(()=>medalleroDesdeRetos(datos),[datos]);
 const cards=grupos[filtro]||[];
 if(!__DEV__)return null;
 return <View style={[styles.root,{paddingTop:inset.top+9}]}>
  <ScrollView contentContainerStyle={{padding:16,paddingBottom:32}}>
   <TouchableOpacity onPress={()=>navigation.goBack()} style={{paddingVertical:8}}><Text style={{color:muted}}>‹ Volver al Admin</Text></TouchableOpacity>
   <Text style={styles.title}>Experiencia Korva · laboratorio</Text>
   <Text style={styles.sub}>Datos ficticios, sin cuentas reales ni kilómetros guardados.</Text>
   <View style={styles.row}>{[0,1,5,15,50].map(n=><TouchableOpacity key={n} onPress={()=>setCantidad(n)} style={[styles.pill,cantidad===n&&styles.on]}><Text style={styles.white}>{n}</Text></TouchableOpacity>)}</View>
   <View style={styles.row}>{[{id:'retos',label:'Mis desafíos'},{id:'medallero',label:'Mi medallero'}].map(v=><TouchableOpacity key={v.id} onPress={()=>setVista(v.id)} style={[styles.tab,vista===v.id&&styles.on]}><Text style={styles.white}>{v.label}</Text></TouchableOpacity>)}</View>
   {vista==='retos'?<>
     {grupos.hero?<View style={styles.hero}><Text style={styles.eyebrow}>TU AVENTURA DESTACADA</Text><Text style={styles.big}>{grupos.hero.challenge}</Text>
      <Text style={styles.sub}>{fkm(grupos.hero.km_completados)} / {fkm(grupos.hero.distancia_total)} km</Text>
      <View style={styles.progress}><View style={[styles.fill,{width:Math.min(100,grupos.hero.porcentaje)+'%'}]}/></View>
      <Text style={styles.sub}>{Math.round(grupos.hero.porcentaje)} % completado</Text>
     </View>:<View style={styles.hero}><Text style={styles.big}>Tu próxima aventura empieza acá</Text><Text style={styles.sub}>Sin retos activos.</Text></View>}
     <Text style={styles.section}>Todos mis desafíos · {grupos.total}</Text>
     <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:14}}>{Object.keys(etiquetas).map(k=>
      <TouchableOpacity key={k} onPress={()=>setFiltro(k)} style={[styles.chip,filtro===k&&styles.on]}><Text style={styles.white}>{etiquetas[k]} ({grupos[k].length})</Text></TouchableOpacity>
     )}</ScrollView>
     {cards.length?cards.slice(0,30).map(item=><View key={item.id} style={styles.compact}>
      <View style={{flex:1}}><Text style={styles.name}>{item.challenge}</Text><Text style={styles.sub}>{fkm(item.km_completados)} / {fkm(item.distancia_total)} km</Text></View>
      <Text style={styles.pct}>{Math.round(item.porcentaje)} %</Text>
     </View>):<Text style={styles.empty}>No hay desafíos en esta categoría.</Text>}
     {cards.length>30&&<Text style={styles.sub}>Mostrando 30 de {cards.length}; la lista definitiva se paginará.</Text>}
   </>:<>
     <Text style={styles.section}>Mi medallero · {medallas.length} conquistas</Text>
     <Text style={styles.sub}>Una conquista se suma al completar el desafío, no al recibir el paquete.</Text>
     <View style={styles.grid}>
      {medallas.length?medallas.map(m=><View key={m.key} style={styles.medal}><Ionicons name="medal-outline" size={39} color={orange}/><Text style={styles.medalTitle} numberOfLines={2}>{m.nombre}</Text>
       <Text style={styles.sub}>{m.fecha?new Date(m.fecha).toLocaleDateString('es-AR'):'Sin fecha'}</Text>
       <Text style={styles.detail}>{m.estadoFisico==='despachado'?'Física despachada':'Física pendiente'}</Text>
      </View>):<Text style={styles.empty}>Tus medallas aparecerán cuando completes desafíos.</Text>}
     </View>
     <Text style={styles.sub}>Los iconos son ilustrativos. En la versión final se usarán las medallas reales.</Text>
   </>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:bg},title:{color:'white',fontSize:23,fontWeight:'800',marginTop:10},sub:{color:muted,fontSize:12,marginTop:4},row:{flexDirection:'row',gap:7,marginTop:16},
 pill:{backgroundColor:surface,borderRadius:10,paddingHorizontal:15,paddingVertical:12},
 tab:{backgroundColor:surface,borderRadius:10,paddingHorizontal:18,paddingVertical:12,flex:1,alignItems:'center'},
 chip:{backgroundColor:surface,borderRadius:12,padding:11,marginRight:8},
 on:{backgroundColor:'#D75D0C'},white:{color:'white',fontWeight:'700',fontSize:12},
 hero:{marginTop:22,backgroundColor:surface,borderRadius:16,padding:19,gap:7},eyebrow:{color:orange,fontSize:10,letterSpacing:1.5,fontWeight:'900'},
 big:{color:'white',fontSize:23,fontWeight:'800'},progress:{height:7,backgroundColor:'#345064',borderRadius:8,overflow:'hidden',marginTop:8},
 fill:{height:7,backgroundColor:orange},section:{color:'white',fontSize:17,fontWeight:'800',marginTop:25,marginBottom:13},
 compact:{flexDirection:'row',alignItems:'center',padding:13,backgroundColor:surface,marginBottom:7,borderRadius:12},
 name:{color:'white',fontWeight:'700'},pct:{color:orange,fontWeight:'800'},empty:{color:muted,padding:18},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:9,marginVertical:14},
 medal:{backgroundColor:surface,borderRadius:14,width:'48%',padding:16,alignItems:'center',gap:7,minHeight:160},
 medalTitle:{color:'white',fontWeight:'700',textAlign:'center'},detail:{color:'#F0BE98',fontSize:11,textAlign:'center'}
});
