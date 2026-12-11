import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapaRecorrido3D from '../components/MapaRecorrido3D';
import { HistoriaInline } from './MapaRecorrido';
const { estadoJourney } = require('../services/mapa3d/journeyCore');
const historia = require('../services/desafios/elChalten');
const cargar = () => require('../services/mapa3d/pruebaChaltenDatos');
export default function ElChaltenPruebaScreen({navigation}) {
 const insets=useSafeAreaInsets();
 const [datos]=useState(()=>__DEV__?cargar():null);
 const [progreso,setProgreso]=useState(0);
 const [seleccion,setSeleccion]=useState(null);
 const [altura,setAltura]=useState(0);
 const km=122*progreso;
 const journey=estadoJourney({checkpoints:historia.checkpoints,kmProgreso:km,distanciaKm:122,completado:progreso===1});
 const actual=journey.checkpoints.find(cp=>cp.id===seleccion?.id);
 const avanzarHito=()=>{if(journey.siguiente){setProgreso(journey.siguiente.kmJourney/122);setSeleccion(journey.siguiente)}};
 if(!__DEV__)return null;
 return <View style={[styles.root,{paddingTop:insets.top+8,paddingBottom:Math.max(12,insets.bottom)}]}>
  <TouchableOpacity onPress={()=>navigation.goBack()} style={styles.button}><Text style={styles.text}>‹ Volver</Text></TouchableOpacity>
  <Text style={styles.title}>El Chaltén · laboratorio 3D</Text>
  <Text style={styles.text}>Progreso simulado · no guarda kilómetros</Text>
  {!datos ? <Text style={styles.text}>Falta el paquete de datos del workflow Expo. Instalalo antes de iniciar Metro.</Text> : <>
  <View style={styles.controls}>{[0,.25,.5,.75,1].map(p=><TouchableOpacity key={p} onPress={()=>{setProgreso(p);setSeleccion(null)}} style={[styles.button,p===progreso&&styles.active]}><Text style={styles.text}>{p*100}%</Text></TouchableOpacity>)}</View>
  <View style={{flex:1}} onLayout={e=>setAltura(e.nativeEvent.layout.height)}>
   {altura>0&&<MapaRecorrido3D escena={datos.escena} horneado={datos.horneado} checkpoints={historia.checkpoints} progreso={progreso} completado={progreso===1} kmUsuario={122*progreso} kmTotalUsuario={122} altura={altura} seleccionadoId={seleccion?.id} onSelect={setSeleccion}/>}
  </View>
  <Text style={styles.text}>{km.toFixed(1)} / 122 km · {journey.checkpoints.filter(cp=>cp.estadoJourney==='conquistado').length}/14 hitos</Text>
  <TouchableOpacity disabled={!journey.siguiente} style={[styles.button,!journey.siguiente&&styles.active]} onPress={avanzarHito}><Text style={styles.text}>{journey.siguiente?'Simular llegada: '+journey.siguiente.nombre:'¡Travesía completada!'}</Text></TouchableOpacity>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hitos}>{journey.checkpoints.map(cp=><TouchableOpacity key={cp.id} style={[styles.button,actual?.id===cp.id&&styles.active]} onPress={()=>setSeleccion(cp)}><Text style={styles.text}>{cp.estadoJourney==='conquistado'?'✓':cp.estadoJourney==='proximo'?'◆':'🔒'} {cp.nombre}</Text><Text style={styles.credito}>{cp.kmJourney.toLocaleString('es-AR',{maximumFractionDigits:3})} km</Text></TouchableOpacity>)}</ScrollView>
  {actual&&<View style={styles.historia}><ScrollView nestedScrollEnabled><HistoriaInline cp={actual} factor={1} distanciaTotal={122} estaDesbloqueado={actual.estadoJourney==='conquistado'} esInicio={actual.id==='inicio'} esFin={actual.id==='meta'} onCerrar={()=>setSeleccion(null)} compacto precisionKm={3}/></ScrollView></View>}
  <Text style={styles.credito}>OSM © colaboradores · ODbL · DEM Mapzen / Tilezen. 121,274 km geográficos; no navegación.</Text>
  </>}
 </View>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:'#0a1a26',padding:8},title:{color:'#fff',fontSize:18,fontWeight:'800',textAlign:'center'},text:{color:'#fff',textAlign:'center',padding:4},controls:{flexDirection:'row',justifyContent:'center',gap:4,marginVertical:6},button:{backgroundColor:'#294351',paddingHorizontal:6,paddingVertical:6,borderRadius:8},active:{backgroundColor:'#e86400'},hitos:{gap:6,paddingVertical:6},historia:{position:'absolute',left:8,right:8,bottom:30,maxHeight:'55%',zIndex:30,elevation:12,backgroundColor:'#0a1a26',borderRadius:16},credito:{color:'#c6d3db',fontSize:10,textAlign:'center'}});
