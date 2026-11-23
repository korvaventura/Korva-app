// English copy for challenge descriptions returned by the existing API.
// Challenge titles stay as branded in the catalog and on the physical items.
const englishDescriptions = {
  'ae54af78-dc6f-4cf5-af31-2c077ba58048': 'Complete 103 km at your own pace and earn the Fin del Mundo medal.',
  '85a362a5-eee7-456d-9027-358d44446004': 'Cover 57 colorful kilometers through the Colombian Caribbean.',
  '64442b1d-12b8-4a58-a951-50ea10cb2131': 'Cover 19.4 km through the Pearl of the Adriatic.',
  '881936a8-2282-4b7d-a94d-24a7c796d789': 'A full expedition around Mount Fuji and to its summit. Explore temples and Japanese culture, the Five Lakes, and the Aokigahara forest before reaching Japan’s highest point: Kengamine, at 3,776 meters.',
  'e6424df6-3949-4503-8af0-69408b4b34a2': 'Virtually follow the French Way from Roncesvalles to Santiago de Compostela. Cover 775 km at your own pace and discover 13 landmarks across the Pyrenees, the Meseta, and Galicia.',
  '54865c93-6b1b-4d2b-8324-71d705133998': 'A 611 km virtual journey from Brindisi to Rome, inspired by the Appia Antica. Discover 13 landmarks across Puglia, Basilicata, Campania, and Lazio as you log activities at your own pace.',
};

export function localizedChallengeDescription(challenge, language) {
  if (!challenge) return '';
  if (language !== 'en') return challenge.description || '';
  return englishDescriptions[challenge.id] || challenge.description || '';
}
