import { useState } from 'react';
import { Text, View, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import LegalDocument from '../components/LegalDocument';
import { TERMINOS } from '../content/legal';
import PrivacidadScreen from './PrivacidadScreen';
import { colors } from '../theme/korvaTheme';
import { useI18n } from '../i18n/I18nContext';
import { TERMS_EN } from '../content/legal';
export default function TerminosScreen({ onAceptar, onVolver }) {
  const { t, language } = useI18n();
  const [aceptado,setAceptado]=useState(false),[privacidad,setPrivacidad]=useState(false),[guardando,setGuardando]=useState(false);
  const aceptar=async()=>{if(!aceptado||guardando)return;setGuardando(true);try{await onAceptar();}catch{Alert.alert(t('legal.saveError'),t('legal.tryAgain'));}finally{setGuardando(false);}};
  if(privacidad)return <PrivacidadScreen onVolver={()=>setPrivacidad(false)}/>;
  return <LegalDocument title={t('legal.termsTitle')} sections={language === 'en' ? TERMS_EN : TERMINOS} onBack={onVolver}>
    <View style={styles.footer}>
      <TouchableOpacity accessibilityRole="button" onPress={()=>setPrivacidad(true)}><Text style={styles.link}>{t('legal.privacyLink')}</Text></TouchableOpacity>
      {onAceptar && <><TouchableOpacity accessibilityRole="checkbox" accessibilityState={{checked:aceptado}} onPress={()=>setAceptado(!aceptado)} style={styles.row}><Text style={styles.check}>{aceptado?'☑':'☐'}</Text><Text style={styles.copy}>{t('legal.acceptText')}</Text></TouchableOpacity><Text style={styles.note}>{t('legal.permissionNote')}</Text><TouchableOpacity accessibilityRole="button" disabled={!aceptado||guardando} onPress={aceptar} style={[styles.button,(!aceptado||guardando)&&{opacity:.4}]}><Text style={styles.label}>{guardando?t('legal.saving'):t('legal.acceptContinue')}</Text></TouchableOpacity></>}
    </View>
  </LegalDocument>;
}
const styles=StyleSheet.create({footer:{padding:20,borderTopWidth:1,borderColor:colors.borderSoft,gap:12},link:{color:colors.actionBlue,fontSize:14,fontWeight:'600'},row:{flexDirection:'row',gap:12,alignItems:'center'},check:{color:colors.brandOrange,fontSize:26},copy:{flex:1,color:colors.textSoft,fontSize:13,lineHeight:19},note:{color:colors.textMuted,fontSize:11},button:{backgroundColor:colors.brandOrange,padding:16,borderRadius:14,alignItems:'center'},label:{color:'#FFF',fontWeight:'800'}});
