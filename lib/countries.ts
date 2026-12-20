export interface CountryOption {
  iso: string;
  dialCode: string;
  nameEn: string;
  nameAr: string;
}

export const COUNTRIES: CountryOption[] = [
  { iso: 'EG', dialCode: '+20', nameEn: 'Egypt', nameAr: 'مصر' },
  { iso: 'SA', dialCode: '+966', nameEn: 'Saudi Arabia', nameAr: 'المملكة العربية السعودية' },
  { iso: 'AE', dialCode: '+971', nameEn: 'United Arab Emirates', nameAr: 'الإمارات العربية المتحدة' },
  { iso: 'JO', dialCode: '+962', nameEn: 'Jordan', nameAr: 'الأردن' },
  { iso: 'QA', dialCode: '+974', nameEn: 'Qatar', nameAr: 'قطر' },
  { iso: 'KW', dialCode: '+965', nameEn: 'Kuwait', nameAr: 'الكويت' },
  { iso: 'BH', dialCode: '+973', nameEn: 'Bahrain', nameAr: 'البحرين' },
  { iso: 'OM', dialCode: '+968', nameEn: 'Oman', nameAr: 'عُمان' },
  { iso: 'LB', dialCode: '+961', nameEn: 'Lebanon', nameAr: 'لبنان' },
  { iso: 'MA', dialCode: '+212', nameEn: 'Morocco', nameAr: 'المغرب' },
  { iso: 'TN', dialCode: '+216', nameEn: 'Tunisia', nameAr: 'تونس' },
  { iso: 'DZ', dialCode: '+213', nameEn: 'Algeria', nameAr: 'الجزائر' },
  { iso: 'IQ', dialCode: '+964', nameEn: 'Iraq', nameAr: 'العراق' },
  { iso: 'US', dialCode: '+1', nameEn: 'United States', nameAr: 'الولايات المتحدة' },
  { iso: 'CA', dialCode: '+1', nameEn: 'Canada', nameAr: 'كندا' },
  { iso: 'GB', dialCode: '+44', nameEn: 'United Kingdom', nameAr: 'المملكة المتحدة' },
  { iso: 'DE', dialCode: '+49', nameEn: 'Germany', nameAr: 'ألمانيا' },
  { iso: 'FR', dialCode: '+33', nameEn: 'France', nameAr: 'فرنسا' },
  { iso: 'NL', dialCode: '+31', nameEn: 'Netherlands', nameAr: 'هولندا' },
  { iso: 'CH', dialCode: '+41', nameEn: 'Switzerland', nameAr: 'سويسرا' },
  { iso: 'SE', dialCode: '+46', nameEn: 'Sweden', nameAr: 'السويد' },
  { iso: 'TR', dialCode: '+90', nameEn: 'Turkey', nameAr: 'تركيا' },
  { iso: 'SG', dialCode: '+65', nameEn: 'Singapore', nameAr: 'سنغافورة' },
  { iso: 'IN', dialCode: '+91', nameEn: 'India', nameAr: 'الهند' },
  { iso: 'AU', dialCode: '+61', nameEn: 'Australia', nameAr: 'أستراليا' },
];

export function findCountryByIso(iso: string): CountryOption | undefined {
  return COUNTRIES.find((c) => c.iso === iso.toUpperCase());
}
