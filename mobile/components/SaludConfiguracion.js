import { useEffect, useRef, useState } from 'react';
import { Alert, DeviceEventEmitter, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { conectar } from '../services/health/healthkitDiagnostico';
import { estadoSalud, plataformaSoportada } from '../services/health/healthkitLectura';
import { autoSyncActivado, setAutoSyncActivado, ejecutarSyncAutomatico } from '../services/health/syncAutomatico';
import { colors } from '../theme/korvaTheme';
import SaludAportesDesafios from './SaludAportesDesafios';
import { useI18n } from '../i18n/I18nContext';

export default function SaludConfiguracion({ userId, abrirAportes = false }) {
  const { t } = useI18n();
  const [abierto,setAbierto]=useState(false),[activo,setActivo]=useState(false),[ocupado,setOcupado]=useState(false),[mensaje,setMensaje]=useState(''),[info,setInfo]=useState(false);
  const vivo=useRef(false),bloqueado=useRef(false);
  const nombre=Platform.OS==='android'?'Health Connect':'Apple Health';
  useEffect(()=>{vivo.current=true;let vigente=true;setActivo(false);setAbierto(!!abrirAportes);setMensaje('');autoSyncActivado(userId).then(v=>{if(vigente)setActivo(v);});return()=>{vigente=false;vivo.current=false;};},[userId]);
  if(!userId || !plataformaSoportada)return null;
  const actualizar=async()=>{
    const r=await ejecutarSyncAutomatico(userId,{forzar:true});
    if(!vivo.current)return;
    if(r?.motivo==='ok') {setMensaje(t('health.updated'));DeviceEventEmitter.emit('korva:movimiento-actualizado',{userId});}
    else if(r?.motivo==='sin_datos')setMensaje(t('health.noDistance'));
    else if(r?.motivo==='sin_permiso')setMensaje(t('health.noPermission'));
    else if(r?.motivo==='en_curso')setMensaje(t('health.syncing'));
    else setMensaje(t('health.updateError'));
  };
  const operar=async(fn)=>{if(bloqueado.current)return;bloqueado.current=true;setOcupado(true);try{await fn();}catch(e){if(vivo.current)Alert.alert(t('health.connectError'),e?.message||t('health.tryAgain'));}finally{bloqueado.current=false;if(vivo.current)setOcupado(false);}};
  const conectarResumen=()=>operar(async()=>{
    const estado=await estadoSalud();if(!estado.disponible)throw Error(t('health.notAvailable').replace('{name}', nombre));
    await conectar();const despues=await estadoSalud();
    // Apple does not disclose per-type read authorization; never label it "all permissions granted".
    if(despues.estadoPermiso!=='ya_pedido')throw Error(t('health.completePermissions'));
    if(!vivo.current)return;
    await setAutoSyncActivado(userId,true);if(!vivo.current)return;setActivo(true);await actualizar();
  });
  const desconectar=()=>Alert.alert(t('health.disconnectTitle'),t('health.disconnectBody'),[{text:t('health.cancel'),style:'cancel'},{text:t('health.disconnect'),style:'destructive',onPress:()=>operar(async()=>{await setAutoSyncActivado(userId,false);if(vivo.current){setActivo(false);setMensaje(t('health.disconnected'));}})}]);
  return <View style={styles.card}>
    <TouchableOpacity accessibilityRole="button" onPress={()=>setAbierto(v=>!v)} style={styles.header}><Text style={styles.title}>{t('health.title')}</Text><Text style={styles.link}>{abierto?t('health.close'):t('health.configure')}</Text></TouchableOpacity>
    <Text style={styles.note}>{activo?t('health.connectedChoose'):t('health.connectChoose')}</Text>
    {abierto && <View style={styles.body}>
      <Text style={styles.status}>{nombre} · {activo?t('health.connected'):t('health.notConnected')}</Text>
      {!activo && <Text style={styles.copy}>{t('health.readData')}</Text>}
      <TouchableOpacity style={[styles.button,activo && styles.syncButton]} disabled={ocupado} onPress={activo?()=>operar(actualizar):conectarResumen} accessibilityRole="button"><Text style={[styles.buttonText,activo && styles.syncText]}>{ocupado?t('health.processing'):activo?t('health.syncNow'):t('health.connect')}</Text></TouchableOpacity>
      {!!mensaje && <Text accessibilityLiveRegion="polite" style={styles.copy}>{mensaje}</Text>}
      <SaludAportesDesafios key={userId} userId={userId} conectado={activo} abiertoInicial={abrirAportes}/>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:info}} onPress={()=>setInfo(v=>!v)}><Text style={styles.link}>{info?t('health.closeOptions'):t('health.options')}</Text></TouchableOpacity>
      {info && <View style={{gap:8}}><Text style={styles.copy}>{t('health.syncExplanation')}</Text>
        {activo && <TouchableOpacity disabled={ocupado} onPress={desconectar} accessibilityRole="button"><Text style={styles.link}>{t('health.disconnectAction')}</Text></TouchableOpacity>}
      </View>}
    </View>}
  </View>;
}
const styles=StyleSheet.create({card:{marginTop:18,borderTopWidth:1,borderTopColor:colors.borderSoft,paddingTop:18},header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12},title:{color:colors.text,fontSize:13,fontWeight:'700',flexShrink:1},note:{color:colors.textMuted,fontSize:11,lineHeight:17,marginTop:7},body:{gap:12,marginTop:20},copy:{color:colors.textSoft,fontSize:12,lineHeight:19},link:{color:colors.actionBlue,fontSize:12,fontWeight:'700',paddingVertical:8},status:{color:'#9DE1C8',fontSize:12,fontWeight:'700'},button:{backgroundColor:colors.brandOrange,padding:14,borderRadius:12,alignItems:'center'},syncButton:{backgroundColor:colors.backgroundDeep,borderWidth:1,borderColor:colors.borderSoft,padding:10,alignSelf:'flex-start'},syncText:{color:colors.actionBlue},buttonText:{color:'#FFF',fontSize:12,fontWeight:'800'},challenge:{borderTopWidth:1,borderTopColor:colors.borderSoft,paddingTop:15,gap:8}});
