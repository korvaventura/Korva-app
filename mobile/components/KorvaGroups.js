import { useCallback, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Share, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../supabase';
import { solicitarGrupo } from '../services/gruposCore';
import { colors } from '../theme/korvaTheme';
import KorvaSheet from './KorvaSheet';
import { useI18n } from '../i18n/I18nContext';

export default function KorvaGroups({ navigation, launcherOnly = false, onGroupsChanged }) {
  const { t, language } = useI18n();
  const [grupos, setGrupos] = useState([]);
  const [visible, setVisible] = useState(false);
  const [modo, setModo] = useState('inicio');
  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const lock = useRef(false);
  const generacion = useRef(0);
  const cargar = useCallback(async () => {
    const turno = ++generacion.current;
    setCargando(true); setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const data = await solicitarGrupo({ session, accion: 'listar' });
      if (turno === generacion.current) setGrupos(data);
    } catch(e) { if (turno === generacion.current) { setGrupos([]); setError(language === 'en' ? t('groups.actionError') : e.message); } }
    finally { if (turno === generacion.current) setCargando(false); }
  }, []);
  useFocusEffect(useCallback(() => { cargar(); return () => { ++generacion.current; }; }, [cargar]));
  const abrir = () => { setModo('inicio'); setVisible(true); cargar(); };
  const ejecutar = async (accion, datos) => {
    if (lock.current) return;
    if (accion === 'crear' && nombre.trim().length < 2) { setError(t('groups.nameTooShort')); return; }
    if (accion === 'unirse' && !/^[A-Z0-9]{6}$/.test(codigo.trim())) { setError(t('groups.invalidCode')); return; }
    lock.current = true; setOcupado(true); setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      await solicitarGrupo({ session, accion, datos });
      setNombre(''); setCodigo(''); setModo('inicio');
      await cargar();
      onGroupsChanged?.();
    } catch(e) { setError(language === 'en' ? t('groups.actionError') : e.message); }
    finally { lock.current = false; setOcupado(false); }
  };
  const tarjetas = grupos.map(g => <View key={g.id} style={styles.card}>
    <View style={styles.row}><Ionicons name="people-outline" size={22} color={colors.brandOrangeSoft}/><Text style={styles.name}>{g.nombre}</Text></View>
    <Text style={styles.label}>{t('groups.inviteCode')}</Text><Text style={styles.code}>{g.codigo}</Text>
    <View style={styles.row}>
      <TouchableOpacity style={styles.secondary} onPress={() => Share.share({ message: language === 'en' ? `Join ${g.nombre} on Korva with code ${g.codigo}. In Community, open Groups and choose Join with a code. https://korva.run` : `Unite a ${g.nombre} en Korva con el código ${g.codigo}. En Comunidad, abrí Grupos y elegí Unirme con código. https://korva.run` }).catch(() => setError(t('groups.shareError')))}><Text style={styles.link}>{t('groups.shareCode')}</Text></TouchableOpacity>
      <TouchableOpacity style={styles.secondary} onPress={() => { setVisible(false); navigation.navigate('Ranking', { grupoId: g.id, tab: 'grupo' }); }}><Text style={styles.link}>{t('groups.viewCommunity')}</Text></TouchableOpacity>
    </View>
    <TouchableOpacity style={styles.secondary} disabled={ocupado} onPress={() => Alert.alert(t('groups.leaveTitle'), t('groups.leaveQuestion').replace('{name}', g.nombre), [{ text: t('groups.cancel'), style:'cancel' }, { text:t('groups.confirmLeave'),style:'destructive',onPress:()=>ejecutar('salir',{group_id:g.id}) }])}><Text style={styles.muted}>{t('groups.leave')}</Text></TouchableOpacity>
  </View>);
  return <>
    {launcherOnly ? (
      <TouchableOpacity style={styles.launcher} onPress={abrir}><Ionicons name="add" size={18} color={colors.actionBlue}/><Text style={styles.link}>{t('groups.launcher')}</Text></TouchableOpacity>
    ) : <>
      <View style={styles.row}><Text style={styles.heading}>{t('groups.mine')}</Text><TouchableOpacity style={styles.secondary} onPress={abrir}><Text style={styles.link}>{t('groups.manage')}</Text></TouchableOpacity></View>
      {cargando ? <ActivityIndicator color={colors.actionBlue}/> : error ? <TouchableOpacity style={styles.card} onPress={abrir}><Text style={styles.body}>{error}</Text><Text style={styles.link}>{t('groups.viewOptions')}</Text></TouchableOpacity> : grupos.length ? tarjetas : <TouchableOpacity style={styles.card} onPress={abrir}><Text style={styles.name}>{t('groups.shareJourney')}</Text><Text style={styles.body}>{t('groups.emptyCopy')}</Text><Text style={styles.link}>{t('groups.explore')}</Text></TouchableOpacity>}
    </>}
    <KorvaSheet visible={visible} title={modo==='crear'?t('groups.create'):modo==='unirse'?t('groups.joinWithCode'):t('groups.mine')} onClose={()=>setVisible(false)}>
      {modo==='inicio' ? <>
        <Text style={styles.body}>{t('groups.intro')}</Text>
        {cargando ? <ActivityIndicator color={colors.actionBlue}/> : tarjetas}
        <TouchableOpacity style={styles.primary} disabled={ocupado} onPress={()=>{setModo('crear');setError('');}}><Text style={styles.primaryText}>{t('groups.create')}</Text></TouchableOpacity>
        <TouchableOpacity style={styles.secondary} disabled={ocupado} onPress={()=>{setModo('unirse');setError('');}}><Text style={styles.link}>{t('groups.joinWithCode')}</Text></TouchableOpacity>
        <Text style={styles.muted}>{t('groups.max')}</Text>
      </> : <>
        <Text style={styles.body}>{modo==='crear'?t('groups.createHint'):t('groups.joinHint')}</Text>
        <Text style={styles.label}>{modo==='crear'?t('groups.name'):t('groups.code')}</Text>
        <TextInput style={styles.input} value={modo==='crear'?nombre:codigo} onChangeText={modo==='crear'?setNombre:v=>setCodigo(v.toUpperCase().replace(/\s/g,''))} placeholder={modo==='crear'?t('groups.createPlaceholder'):'ABC123'} placeholderTextColor={colors.textMuted} maxLength={modo==='crear'?60:6} autoCapitalize={modo==='crear'?'words':'characters'} autoCorrect={false} editable={!ocupado}/>
        <TouchableOpacity style={[styles.primary,ocupado&&{opacity:0.5}]} disabled={ocupado} onPress={()=>ejecutar(modo==='crear'?'crear':'unirse',modo==='crear'?{nombre:nombre.trim()}:{codigo:codigo.trim()})}>{ocupado?<ActivityIndicator color={colors.text}/>:<Text style={styles.primaryText}>{modo==='crear'?t('groups.create'):t('groups.join')}</Text>}</TouchableOpacity>
        <TouchableOpacity style={styles.secondary} disabled={ocupado} onPress={()=>{setModo('inicio');setError('');}}><Text style={styles.link}>{t('groups.back')}</Text></TouchableOpacity>
      </>}
      {!!error && <View style={styles.error} accessibilityLiveRegion="polite"><Text style={styles.body}>{error}</Text>{modo==='inicio'&&<TouchableOpacity style={styles.secondary} onPress={cargar}><Text style={styles.link}>Reintentar</Text></TouchableOpacity>}</View>}
    </KorvaSheet>
  </>;
}
const styles=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',gap:12},heading:{flex:1,fontSize:19,fontWeight:'800',color:colors.text},
 card:{backgroundColor:colors.surfaceSoft,borderRadius:20,padding:18,borderWidth:1,borderColor:colors.borderSoft,marginBottom:12},
 name:{flex:1,fontSize:17,fontWeight:'700',color:colors.text},body:{color:colors.textSoft,fontSize:14,lineHeight:22,marginBottom:14},
 label:{color:colors.textMuted,fontSize:12,marginTop:12,marginBottom:8},code:{color:colors.text,fontSize:22,fontWeight:'700',letterSpacing:3,marginBottom:12},
 secondary:{minHeight:44,justifyContent:'center',paddingVertical:10},link:{color:colors.actionBlue,fontWeight:'600',fontSize:13},muted:{color:colors.textMuted,fontSize:12,lineHeight:19},
 primary:{backgroundColor:colors.brandOrange,minHeight:50,borderRadius:14,alignItems:'center',justifyContent:'center',marginTop:12,marginBottom:12},primaryText:{color:colors.text,fontSize:15,fontWeight:'700'},
 input:{backgroundColor:colors.surfaceSoft,color:colors.text,borderRadius:14,borderWidth:1,borderColor:colors.border,padding:16,fontSize:16},
 launcher:{minHeight:40,paddingHorizontal:12,borderRadius:12,borderWidth:1,borderColor:colors.borderSoft,flexDirection:'row',alignItems:'center',gap:6},
 error:{backgroundColor:colors.surfaceSoft,borderRadius:14,padding:16,marginTop:12},
});
