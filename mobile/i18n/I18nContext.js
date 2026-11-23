import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { messages } from './messages';

const STORAGE_KEY = 'korva:language';
const I18nContext = createContext(null);

export function localeForLanguage(language) {
  return language === 'en' ? 'en-US' : 'es-AR';
}

export function detectDeviceLanguage() {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale || 'es';
    return /^en(?:-|$)/i.test(locale) ? 'en' : 'es';
  } catch {
    return 'es';
  }
}

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState(detectDeviceLanguage);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (mounted && (saved === 'en' || saved === 'es')) setLanguageState(saved);
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  const setLanguage = useCallback(async (nextLanguage) => {
    if (nextLanguage !== 'en' && nextLanguage !== 'es') return;
    setLanguageState(nextLanguage);
    try { await AsyncStorage.setItem(STORAGE_KEY, nextLanguage); } catch {}
  }, []);

  const t = useCallback((key, fallback) => {
    return messages[language]?.[key] ?? messages.es[key] ?? fallback ?? key;
  }, [language]);

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}
