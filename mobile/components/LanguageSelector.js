import { Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../theme/korvaTheme';
import { useI18n } from '../i18n/I18nContext';

export default function LanguageSelector({ compact = false }) {
  const { language, setLanguage, t } = useI18n();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('language.label')}
      style={{ alignItems: 'center', gap: 7 }}
    >
      {!compact && (
        <Text style={{ color: colors.textMuted, fontSize: 11, letterSpacing: 0.5 }}>
          {t('language.label')}
        </Text>
      )}
      <View style={{ flexDirection: 'row', borderRadius: 10, padding: 3, backgroundColor: colors.surface }}>
        {['es', 'en'].map((option) => {
          const selected = language === option;
          return (
            <TouchableOpacity
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setLanguage(option)}
              style={{
                borderRadius: 8,
                paddingVertical: compact ? 6 : 7,
                paddingHorizontal: compact ? 10 : 13,
                backgroundColor: selected ? colors.brandOrange : 'transparent',
              }}
            >
              <Text style={{ color: selected ? '#FFFFFF' : colors.textSoft, fontSize: 12, fontWeight: '700' }}>
                {option === 'es' ? 'Español' : 'English'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
