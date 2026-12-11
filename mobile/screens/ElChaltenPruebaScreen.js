import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapaRecorrido3D from '../components/MapaRecorrido3D';
const cargar = () => require('../services/mapa3d/pruebaChaltenDatos');
const paradas = [0,31.75,63.5,95.25,127].map((km,i)=>({id:'prueba_'+i,nombre:i===0?'Inicio de traza':i===4?'Fin de traza':'Marcador técnico '+i,km,kmFisico:km}));
export default function ElChaltenPruebaScreen({navigation}) {
 const insets=useSafeAreaInsets();
 const [datos]=useState(()=>__DEV__?cargar():null);
 const [progreso,setProgreso]=useState(0);
 const [seleccion,setSeleccion]=useState(null);
 const [altura,setAltura]=useState(0);
 if(!__DEV__)return null;
 return <View style={[styles.root,{paddingTop:insets.top+8,paddingBottom:Math.max(12,insets.bottom)}]}>
  <TouchableOpacity onPress={()=>navigation.goBack()} style={styles.button}><Text style={styles.text}>‹ Volver</Text></TouchableOpacity>
  <Text style={styles.title}>El Chaltén · laboratorio 3D</Text>
  <Text style={styles.text}>Progreso simulado · no guarda kilómetros</Text>
  {!datos ? <Text style={styles.text}>Falta el paquete de datos del workflow Expo. Instalalo antes de iniciar Metro.</Text> : <>
  <View style={styles.controls}>{[0,.25,.5,.75,1].map(p=><TouchableOpacity key={p} onPress={()=>{setProgreso(p);setSeleccion(null)}} style={[styles.button,p===progreso&&styles.active]}><Text style={styles.text}>{p*100}%</Text></TouchableOpacity>)}</View>
  <View style={{flex:1}} onLayout={e=>setAltura(e.nativeEvent.layout.height)}>
   {altura>0&&<MapaRecorrido3D escena={datos.escena} horneado={datos.horneado} checkpoints={paradas} progreso={progreso} completado={false} kmUsuario={127*progreso} kmTotalUsuario={127} altura={altura} seleccionadoId={seleccion?.id} onSelect={setSeleccion}/>}
  </View>
  <Text style={styles.text}>{seleccion?.nombre||''} · {(127*progreso).toFixed(1)} / 127 km virtuales</Text>
  <Text style={styles.credito}>OSM © colaboradores · ODbL · DEM Mapzen / Tilezen. 11,25 km geográficos de prueba; no navegación.</Text>
  </>}
 </View>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:'#0a1a26',padding:8},title:{color:'#fff',fontSize:18,fontWeight:'800',textAlign:'center'},text:{color:'#fff',textAlign:'center',padding:4},controls:{flexDirection:'row',justifyContent:'center',gap:4,marginVertical:6},button:{backgroundColor:'#294351',paddingHorizontal:6,paddingVertical:6,borderRadius:8},active:{backgroundColor:'#e86400'},credito:{color:'#c6d3db',fontSize:10,textAlign:'center'}});
