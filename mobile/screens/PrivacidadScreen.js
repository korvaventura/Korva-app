import LegalDocument from '../components/LegalDocument';
import { PRIVACIDAD, PRIVACY_EN } from '../content/legal';
import { useI18n } from '../i18n/I18nContext';
export default function PrivacidadScreen({ onVolver }) {
  const { t, language } = useI18n();
  return <LegalDocument title={t('legal.privacyTitle')} sections={language === 'en' ? PRIVACY_EN : PRIVACIDAD} onBack={onVolver} />;
}
