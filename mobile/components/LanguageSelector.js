import { Modal, Pressable, Text, TouchableOpacity } from 'react-native';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/korvaTheme';
import { useI18n } from '../i18n/I18nContext';

export default function LanguageSelector() {
  const { language, setLanguage, t } = useI18n();
  const [open, setOpen] = useState(false);
  const current = language === 'en' ? { flag: '🇬🇧', code: 'EN' } : { flag: '🇪🇸', code: 'ESP' };

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('language.label')}
        accessibilityHint={t('language.openHint')}
        onPress={() => setOpen(true)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 15, paddingVertical: 6, paddingHorizontal: 9, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.borderSoft }}
      >
        <Text style={{ fontSize: 14 }}>{current.flag}</Text>
        <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>{current.code}</Text>
        <Ionicons name="chevron-down" size={12} color={colors.textMuted} />
      </TouchableOpacity>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'flex-end', justifyContent: 'flex-start', paddingTop: 90, paddingRight: 18 }}>
          <Pressable onPress={(event) => event.stopPropagation()} accessibilityRole="radiogroup" accessibilityLabel={t('language.label')} style={{ minWidth: 190, borderRadius: 14, padding: 8, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderSoft, elevation: 8 }}>
            <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 7 }}>{t('language.label')}</Text>
            {['es', 'en'].map((option) => {
              const selected = language === option;
              return (
                <TouchableOpacity
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => { setLanguage(option); setOpen(false); }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 11, backgroundColor: selected ? colors.backgroundDeep : 'transparent' }}
                >
                  <Text style={{ fontSize: 17 }}>{option === 'es' ? '🇪🇸' : '🇬🇧'}</Text>
                  <Text style={{ flex: 1, color: colors.text, fontSize: 13, fontWeight: selected ? '800' : '600' }}>{t(option === 'es' ? 'language.spanish' : 'language.english')}</Text>
                  {selected && <Ionicons name="checkmark" size={16} color={colors.brandOrangeSoft} />}
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
