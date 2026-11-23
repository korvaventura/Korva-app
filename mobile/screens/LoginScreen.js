import { SafeAreaView } from 'react-native-safe-area-context';
import TerminosScreen from './TerminosScreen';
import { colors } from '../theme/korvaTheme';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform, Animated, ScrollView } from 'react-native';
import { useState, useEffect, useRef } from 'react';
import { supabase } from '../supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../i18n/I18nContext';
import LanguageSelector from '../components/LanguageSelector';

const BACKEND_URL = 'https://korva-app-production.up.railway.app';

export default function LoginScreen({ onLogin }) {
  const { t, language } = useI18n();
  const [verLegal, setVerLegal] = useState(false);
  const [modo, setModo] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [resetEnviado, setResetEnviado] = useState(false);
  const [verPassword, setVerPassword] = useState(false);
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [verPasswordConfirm, setVerPasswordConfirm] = useState(false);
  const [biometriaDisponible, setBiometriaDisponible] = useState(false);
  const [savedPassword, setSavedPassword] = useState('');
  const [fusionFallida, setFusionFallida] = useState(null); // null | 'notificada' | 'sin_notificar'

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const passwordRef = useRef(null);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();
    // Cargar email guardado
    AsyncStorage.getItem('ultimo_email').then(e => { if (e) setEmail(e); });
    // Verificar si biometría disponible y hay credenciales guardadas
    const checkBiometria = async () => {
      const compatible = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      const pass = await AsyncStorage.getItem('saved_password');
      setBiometriaDisponible(compatible && enrolled && !!pass);
      if (pass) setSavedPassword(pass);
    };
    checkBiometria();
  }, []);

  const handleLogin = async () => {
    if (cargando) return;
    if (!email.trim() || !password) { setMensaje(t('auth.allFieldsRequired')); return; }
    setCargando(true); setMensaje('');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) throw error;
      await AsyncStorage.setItem('ultimo_email', email);
      await AsyncStorage.setItem('saved_password', password);
      setSavedPassword(password);
      setBiometriaDisponible(true);
      onLogin(data.user);
    } catch (error) {
      setMensaje(t('auth.invalidCredentials'));
    } finally { setCargando(false); }
  };

  const handleRegistro = async () => {
    if (cargando) return;
    if (!email.trim() || !password || !nombre.trim()) { setMensaje(t('auth.allFieldsRequired')); return; }
    if (password.length < 8) { setMensaje(t('auth.passwordLength')); return; }
    if (!/[A-Z]/.test(password)) { setMensaje(t('auth.passwordUppercase')); return; }
    if (!/[0-9]/.test(password)) { setMensaje(t('auth.passwordNumber')); return; }
    if (password !== passwordConfirm) { setMensaje(t('auth.passwordsMismatch')); return; }
    setCargando(true); setMensaje('');
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(), password, options: { data: { name: nombre } }
      });
      if (error) throw error;
      const perfilRes = await fetch(`${BACKEND_URL}/usuarios/perfil`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: data.user.id, email, name: nombre })
      });
      const perfilData = await perfilRes.json();
      await AsyncStorage.setItem('ultimo_email', email);
      await AsyncStorage.setItem('saved_password', password);
      setSavedPassword(password);
      setBiometriaDisponible(true);

      if (perfilData.mensaje === 'fusion_fallida_notificada') {
        setFusionFallida('notificada');
        return;
      }
      if (perfilData.mensaje === 'fusion_fallida_sin_notificar') {
        setFusionFallida('sin_notificar');
        return;
      }
      onLogin(data.user);
    } catch (error) {
      setMensaje(error.message || t('auth.registerError'));
    } finally { setCargando(false); }
  };

  const handleReset = async () => {
    if (!email) { setMensaje(t('auth.enterEmailFirst')); return; }
    setCargando(true); setMensaje('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: 'https://korva-app-production.up.railway.app/auth/reset',
      });
      if (error) throw error;
      setResetEnviado(true);
    } catch (error) {
      setMensaje(t('auth.emailSendError'));
    } finally { setCargando(false); }
  };

  const loginConBiometria = async () => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: t('auth.identityPrompt'),
        cancelLabel: t('auth.cancel'),
        fallbackLabel: t('auth.usePassword'),
      });
      if (result.success) {
        const savedEmail = await AsyncStorage.getItem('ultimo_email');
        const savedPass = await AsyncStorage.getItem('saved_password');
        if (!savedEmail || !savedPass) { setMensaje(t('auth.noSavedCredentials')); return; }
        setCargando(true);
        const { data, error } = await supabase.auth.signInWithPassword({ email: savedEmail, password: savedPass });
        if (error) throw error;
        onLogin(data.user);
      }
    } catch (e) {
      setMensaje(t('auth.biometricError'));
    } finally { setCargando(false); }
  };

  const cambiarModo = (nuevoModo) => {
    setModo(nuevoModo);
    setMensaje('');
    setResetMode(false);
    setResetEnviado(false);
  };

  if (fusionFallida) {
    return (
      <View style={styles.container}>
        <View style={styles.resetCard}>
          <Text style={styles.resetEmoji}>{fusionFallida === 'notificada' ? '⚙️' : '📞'}</Text>
          <Text style={styles.resetTitulo}>
            {fusionFallida === 'notificada' ? t('auth.accountIssueTitle') : t('auth.contactUs')}
          </Text>
          {fusionFallida === 'notificada' ? (
            <Text style={styles.resetTexto}>
              {t('auth.accountIssueNotified')}
            </Text>
          ) : (
            <Text style={styles.resetTexto}>
              {t('auth.accountIssueContact')}
            </Text>
          )}
          <TouchableOpacity style={styles.button} onPress={() => { setFusionFallida(null); setCargando(false); }}>
            <Text style={styles.buttonText}>{t('common.understood')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (resetEnviado) {
    return (
      <View style={styles.container}>
        <View style={styles.resetCard}>
          <Text style={styles.resetEmoji}>📧</Text>
          <Text style={styles.resetTitulo}>{t('auth.emailSent')}</Text>
          <Text style={styles.resetTexto}>{t('auth.emailInstructions')}</Text>
          <TouchableOpacity style={styles.button} onPress={() => { setResetMode(false); setResetEnviado(false); }}>
            <View style={styles.btnRow}>
              <Text style={styles.buttonText}>{t('auth.backToLogin')}</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (verLegal) return <TerminosScreen onVolver={() => setVerLegal(false)} />;

  return (
    <SafeAreaView style={styles.screen}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">

      <Animated.View style={[styles.hero, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        <Ionicons name="compass-outline" size={36} color={colors.brandOrangeSoft} style={{ marginBottom: 12 }} />
        <Text style={styles.logo}>KORVA</Text>
        <Text style={styles.adventure}>{language === 'en' ? 'ADVENTURES' : 'AVENTURAS'}</Text>
        <Text style={styles.tagline}>{t('auth.tagline.first')}</Text>
        <Text style={styles.taglineBold}>{t('auth.tagline.second')}</Text>
      </Animated.View>

      <View style={{ alignItems: 'center', marginBottom: 18 }}>
        <LanguageSelector compact />
      </View>

      <Animated.View style={[styles.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>

        {!resetMode ? (
          <>
            <View style={styles.modoRow}>
              <TouchableOpacity
                style={[styles.modoBtn, modo === 'login' && styles.modoBtnActivo]}
                disabled={cargando}
                onPress={() => cambiarModo('login')}
              >
                <Text style={[styles.modoBtnText, modo === 'login' && styles.modoBtnTextActivo]}>
                  {t('auth.login')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modoBtn, modo === 'registro' && styles.modoBtnActivo]}
                disabled={cargando}
                onPress={() => cambiarModo('registro')}
              >
                <Text style={[styles.modoBtnText, modo === 'registro' && styles.modoBtnTextActivo]}>
                  {t('auth.register')}
                </Text>
              </TouchableOpacity>
            </View>

            {modo === 'registro' && (
              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>{t('auth.fullName')}</Text>
                <TextInput
                  style={styles.input}
                  value={nombre}
                  onChangeText={setNombre}
                  placeholder={t('auth.namePlaceholder')}
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="words"
                />
              </View>
            )}

            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>{t('auth.email')}</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder={t('auth.emailPlaceholder')}
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>{t('auth.password')}</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={[styles.input, { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0 }]}
                  ref={passwordRef}
                  value={password}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete={modo === 'login' ? 'current-password' : 'new-password'}
                  textContentType={modo === 'login' ? 'password' : 'newPassword'}
                  returnKeyType={modo === 'login' ? 'go' : 'next'}
                  onSubmitEditing={() => { if (modo === 'login' && !cargando) handleLogin(); }}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!verPassword}
                />
                <TouchableOpacity style={styles.ojito} accessibilityRole="button" accessibilityLabel={verPassword ? t('auth.hidePassword') : t('auth.showPassword')} onPress={() => setVerPassword(!verPassword)}>
                  <Ionicons name={verPassword ? "eye-off-outline" : "eye-outline"} size={22} color={colors.textSoft} />
                </TouchableOpacity>
              </View>
              {modo === 'registro' && password.length > 0 && (
                <View style={styles.verificadorBox}>
                  <Text style={[styles.verificadorItem, password.length >= 8 && styles.verificadorOk]}>
                    {password.length >= 8 ? '✅' : '❌'} {t('password.minimumLength')}
                  </Text>
                  <Text style={[styles.verificadorItem, /[A-Z]/.test(password) && styles.verificadorOk]}>
                    {/[A-Z]/.test(password) ? '✅' : '❌'} {t('password.oneUppercase')}
                  </Text>
                  <Text style={[styles.verificadorItem, /[0-9]/.test(password) && styles.verificadorOk]}>
                    {/[0-9]/.test(password) ? '✅' : '❌'} {t('password.oneNumber')}
                  </Text>
                </View>
              )}
            </View>

            {modo === 'registro' && (
              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>{t('auth.confirmPassword')}</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.input, { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0 }]}
                    value={passwordConfirm}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="newPassword"
                    onChangeText={setPasswordConfirm}
                    placeholder="••••••••"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!verPasswordConfirm}
                  />
                  <TouchableOpacity style={styles.ojito} onPress={() => setVerPasswordConfirm(!verPasswordConfirm)}>
                    <Ionicons name={verPasswordConfirm ? "eye-off-outline" : "eye-outline"} size={22} color={colors.textSoft} />
                  </TouchableOpacity>
                </View>
                {passwordConfirm.length > 0 && (
                  <Text style={[styles.verificadorItem, password === passwordConfirm ? styles.verificadorOk : styles.verificadorError, { marginTop: 6 }]}>
                    {password === passwordConfirm ? t('auth.passwordsMatch') : t('auth.passwordsDoNotMatch')}
                  </Text>
                )}
              </View>
            )}

            {mensaje ? (
              <View style={styles.mensajeBox}>
                <Text style={styles.mensaje}>⚠️ {mensaje}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[styles.button, cargando && styles.buttonDisabled]}
              onPress={modo === 'login' ? handleLogin : handleRegistro}
              disabled={cargando}
            >
              {cargando ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <View style={styles.btnRow}>
                  <Text style={styles.buttonText}>
                    {modo === 'login' ? t('auth.login') : t('auth.createAccount')}
                  </Text>
                  <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
                </View>
              )}
            </TouchableOpacity>

            {modo === 'login' && biometriaDisponible && (
              <TouchableOpacity style={styles.biometriaBtn} disabled={cargando} onPress={loginConBiometria}>
                <View style={styles.btnRow}><Ionicons name="finger-print-outline" size={20} color={colors.textSoft} /><Text style={styles.biometriaBtnText}>{t('auth.biometricsOption')}</Text></View>
              </TouchableOpacity>
            )}

            {modo === 'login' && (
              <TouchableOpacity onPress={() => setResetMode(true)} style={styles.olvideBtnContainer}>
                <Text style={styles.olvideBtnText}>{t('auth.forgotPassword')}</Text>
              </TouchableOpacity>
            )}


          </>
        ) : (
          <>
            <Text style={styles.resetTituloForm}>🔑 {t('auth.resetPassword')}</Text>
            <Text style={styles.resetSubtitulo}>{t('auth.resetHint')}</Text>

            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>{t('auth.email')}</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder={t('auth.emailPlaceholder')}
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="go"
                onSubmitEditing={() => { if (!cargando) handleReset(); }}
              />
            </View>

            {mensaje ? (
              <View style={styles.mensajeBox}>
                <Text style={styles.mensaje}>⚠️ {mensaje}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[styles.button, cargando && styles.buttonDisabled]}
              onPress={handleReset}
              disabled={cargando}
            >
              {cargando ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <View style={styles.btnRow}>
                  <Text style={styles.buttonText}>{t('auth.sendLink')}</Text>
                  <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setResetMode(false)} style={styles.olvideBtnContainer}>
              <View style={styles.btnRowBack}>
                <Ionicons name="arrow-back" size={14} color="#4a6a8a" />
                <Text style={styles.olvideBtnText}>{t('auth.backToLogin')}</Text>
              </View>
            </TouchableOpacity>
          </>
        )}
        <TouchableOpacity accessibilityRole="button" onPress={() => setVerLegal(true)} style={{ paddingVertical: 20 }}><Text style={{ color: colors.actionBlue, textAlign: 'center' }}>{t('auth.termsAndPrivacy')}</Text></TouchableOpacity>
      </Animated.View>
    </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 24 },
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 24 },
  hero: { alignItems: 'center', marginBottom: 32 },
  medallaEmoji: { fontSize: 64, marginBottom: 10 },
  logo: { fontSize: 34, fontWeight: 'bold', color: colors.text, letterSpacing: 5, marginBottom: 10 },
  adventure: { color: colors.brandOrangeSoft, fontSize: 13, fontWeight: '700', letterSpacing: 4, marginBottom: 18 },
  tagline: { fontSize: 16, color: colors.textSoft, marginBottom: 2 },
  taglineBold: { fontSize: 18, fontWeight: 'bold', color: colors.brandOrange },
  card: { backgroundColor: colors.surfaceSoft, borderRadius: 24, padding: 20, borderWidth: 1, borderColor: colors.borderSoft },
  modoRow: { flexDirection: 'row', marginBottom: 24, backgroundColor: colors.background, borderRadius: 12, padding: 4 },
  modoBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 10 },
  modoBtnActivo: { backgroundColor: colors.surfaceRaised },
  modoBtnText: { color: colors.textMuted, fontWeight: 'bold', fontSize: 14 },
  modoBtnTextActivo: { color: colors.text },
  inputContainer: { marginBottom: 16 },
  inputLabel: { fontSize: 12, fontWeight: '600', color: colors.textSoft, letterSpacing: 0.4, marginBottom: 6 },
  input: { backgroundColor: colors.background, borderRadius: 12, padding: 14, color: colors.text, fontSize: 15, borderWidth: 1, borderColor: colors.border },
  inputRow: { flexDirection: 'row', alignItems: 'center' },
  ojito: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, padding: 14, borderTopRightRadius: 12, borderBottomRightRadius: 12, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 0 },
  mensajeBox: { backgroundColor: '#2a1a1a', borderRadius: 10, padding: 12, marginBottom: 12 },
  mensaje: { color: colors.brandOrange, fontSize: 13, textAlign: 'center' },
  button: { backgroundColor: colors.brandOrange, paddingVertical: 16, borderRadius: 12, alignItems: 'center', marginTop: 4, marginBottom: 16 },
  buttonDisabled: { backgroundColor: '#2a3a4a' },
  buttonText: { color: colors.text, fontWeight: 'bold', fontSize: 16 },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnRowBack: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  olvideBtnContainer: { alignItems: 'center', justifyContent: 'center', minHeight: 44, marginBottom: 4 },
  olvideBtnText: { color: colors.actionBlue, fontSize: 13 },
  switchText: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  switchLink: { color: colors.actionBlue, fontWeight: 'bold' },
  resetTituloForm: { fontSize: 18, fontWeight: 'bold', color: colors.text, marginBottom: 8 },
  resetSubtitulo: { fontSize: 13, color: colors.textSoft, lineHeight: 20, marginBottom: 20 },
  resetCard: { backgroundColor: colors.surfaceSoft, borderRadius: 24, padding: 40, margin: 24, alignItems: 'center' },
  resetEmoji: { fontSize: 48, marginBottom: 16 },
  resetTitulo: { fontSize: 22, fontWeight: 'bold', color: colors.text, marginBottom: 12 },
  resetTexto: { fontSize: 14, color: colors.textSoft, textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  verificadorBox: { marginTop: 8, gap: 4 },
  verificadorItem: { fontSize: 12, color: colors.textMuted },
  verificadorOk: { color: '#4CAF50' },
  verificadorError: { color: colors.brandOrange },
  biometriaBtn: { backgroundColor: colors.surfaceSoft, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 12, borderWidth: 1, borderColor: colors.actionBlue },
  biometriaBtnText: { color: colors.textSoft, fontWeight: 'bold', fontSize: 14 },
});
