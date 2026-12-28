export interface Country {
  /** ISO 3166-1 numeric code (3 digits, matches world-atlas/countries-110m.json) */
  numericId: string;
  /** ISO 3166-1 alpha-2 code */
  code: string;
  /** Canonical name in Portuguese (stored in drakkar_deals.country_region) */
  name: string;
  /** Name in English (used for search and legacy alias matching) */
  en: string;
  /** Optional extra aliases / abbreviations for legacy values and search */
  aliases?: string[];
}

export const COUNTRIES: Country[] = [
  { numericId: '004', code: 'AF', name: 'Afeganistão', en: 'Afghanistan' },
  { numericId: '710', code: 'ZA', name: 'África do Sul', en: 'South Africa' },
  { numericId: '008', code: 'AL', name: 'Albânia', en: 'Albania' },
  { numericId: '276', code: 'DE', name: 'Alemanha', en: 'Germany', aliases: ['de'] },
  { numericId: '024', code: 'AO', name: 'Angola', en: 'Angola' },
  { numericId: '682', code: 'SA', name: 'Arábia Saudita', en: 'Saudi Arabia' },
  { numericId: '012', code: 'DZ', name: 'Argélia', en: 'Algeria' },
  { numericId: '032', code: 'AR', name: 'Argentina', en: 'Argentina' },
  { numericId: '051', code: 'AM', name: 'Armênia', en: 'Armenia' },
  { numericId: '036', code: 'AU', name: 'Austrália', en: 'Australia' },
  { numericId: '040', code: 'AT', name: 'Áustria', en: 'Austria' },
  { numericId: '031', code: 'AZ', name: 'Azerbaijão', en: 'Azerbaijan' },
  { numericId: '044', code: 'BS', name: 'Bahamas', en: 'Bahamas' },
  { numericId: '050', code: 'BD', name: 'Bangladesh', en: 'Bangladesh' },
  { numericId: '052', code: 'BB', name: 'Barbados', en: 'Barbados' },
  { numericId: '048', code: 'BH', name: 'Bahrein', en: 'Bahrain' },
  { numericId: '056', code: 'BE', name: 'Bélgica', en: 'Belgium' },
  { numericId: '084', code: 'BZ', name: 'Belize', en: 'Belize' },
  { numericId: '204', code: 'BJ', name: 'Benin', en: 'Benin' },
  { numericId: '112', code: 'BY', name: 'Bielorrússia', en: 'Belarus' },
  { numericId: '068', code: 'BO', name: 'Bolívia', en: 'Bolivia' },
  { numericId: '070', code: 'BA', name: 'Bósnia e Herzegovina', en: 'Bosnia and Herzegovina', aliases: ['Bosnia'] },
  { numericId: '072', code: 'BW', name: 'Botsuana', en: 'Botswana' },
  { numericId: '076', code: 'BR', name: 'Brasil', en: 'Brazil', aliases: ['br', 'bra'] },
  { numericId: '096', code: 'BN', name: 'Brunei', en: 'Brunei' },
  { numericId: '100', code: 'BG', name: 'Bulgária', en: 'Bulgaria' },
  { numericId: '854', code: 'BF', name: 'Burkina Faso', en: 'Burkina Faso' },
  { numericId: '108', code: 'BI', name: 'Burundi', en: 'Burundi' },
  { numericId: '064', code: 'BT', name: 'Butão', en: 'Bhutan' },
  { numericId: '132', code: 'CV', name: 'Cabo Verde', en: 'Cape Verde' },
  { numericId: '120', code: 'CM', name: 'Camarões', en: 'Cameroon' },
  { numericId: '116', code: 'KH', name: 'Camboja', en: 'Cambodia' },
  { numericId: '124', code: 'CA', name: 'Canadá', en: 'Canada', aliases: ['ca', 'can'] },
  { numericId: '634', code: 'QA', name: 'Catar', en: 'Qatar' },
  { numericId: '398', code: 'KZ', name: 'Cazaquistão', en: 'Kazakhstan' },
  { numericId: '148', code: 'TD', name: 'Chade', en: 'Chad' },
  { numericId: '152', code: 'CL', name: 'Chile', en: 'Chile' },
  { numericId: '156', code: 'CN', name: 'China', en: 'China' },
  { numericId: '196', code: 'CY', name: 'Chipre', en: 'Cyprus' },
  { numericId: '170', code: 'CO', name: 'Colômbia', en: 'Colombia' },
  { numericId: '178', code: 'CG', name: 'Congo', en: 'Republic of the Congo' },
  { numericId: '180', code: 'CD', name: 'Congo (RDC)', en: 'Democratic Republic of the Congo', aliases: ['Dem. Rep. Congo', 'DR Congo', 'RDC'] },
  { numericId: '408', code: 'KP', name: 'Coreia do Norte', en: 'North Korea' },
  { numericId: '410', code: 'KR', name: 'Coreia do Sul', en: 'South Korea' },
  { numericId: '384', code: 'CI', name: 'Costa do Marfim', en: 'Ivory Coast', aliases: ["Côte d'Ivoire"] },
  { numericId: '188', code: 'CR', name: 'Costa Rica', en: 'Costa Rica' },
  { numericId: '191', code: 'HR', name: 'Croácia', en: 'Croatia' },
  { numericId: '192', code: 'CU', name: 'Cuba', en: 'Cuba' },
  { numericId: '208', code: 'DK', name: 'Dinamarca', en: 'Denmark' },
  { numericId: '262', code: 'DJ', name: 'Djibuti', en: 'Djibouti' },
  { numericId: '218', code: 'EC', name: 'Equador', en: 'Ecuador' },
  { numericId: '818', code: 'EG', name: 'Egito', en: 'Egypt' },
  { numericId: '222', code: 'SV', name: 'El Salvador', en: 'El Salvador' },
  { numericId: '784', code: 'AE', name: 'Emirados Árabes Unidos', en: 'United Arab Emirates', aliases: ['EAU', 'UAE', 'Dubai'] },
  { numericId: '232', code: 'ER', name: 'Eritreia', en: 'Eritrea' },
  { numericId: '703', code: 'SK', name: 'Eslováquia', en: 'Slovakia' },
  { numericId: '705', code: 'SI', name: 'Eslovênia', en: 'Slovenia' },
  { numericId: '724', code: 'ES', name: 'Espanha', en: 'Spain', aliases: ['es', 'esp'] },
  { numericId: '840', code: 'US', name: 'Estados Unidos', en: 'United States of America', aliases: ['EUA', 'USA', 'US', 'United States', 'America', 'Estados Unidos da America'] },
  { numericId: '233', code: 'EE', name: 'Estônia', en: 'Estonia' },
  { numericId: '748', code: 'SZ', name: 'Essuatíni', en: 'Eswatini', aliases: ['Swaziland'] },
  { numericId: '231', code: 'ET', name: 'Etiópia', en: 'Ethiopia' },
  { numericId: '242', code: 'FJ', name: 'Fiji', en: 'Fiji' },
  { numericId: '608', code: 'PH', name: 'Filipinas', en: 'Philippines' },
  { numericId: '246', code: 'FI', name: 'Finlândia', en: 'Finland' },
  { numericId: '250', code: 'FR', name: 'França', en: 'France', aliases: ['fr', 'fra'] },
  { numericId: '266', code: 'GA', name: 'Gabão', en: 'Gabon' },
  { numericId: '270', code: 'GM', name: 'Gâmbia', en: 'Gambia' },
  { numericId: '288', code: 'GH', name: 'Gana', en: 'Ghana' },
  { numericId: '268', code: 'GE', name: 'Geórgia', en: 'Georgia' },
  { numericId: '300', code: 'GR', name: 'Grécia', en: 'Greece' },
  { numericId: '304', code: 'GL', name: 'Groenlândia', en: 'Greenland' },
  { numericId: '320', code: 'GT', name: 'Guatemala', en: 'Guatemala' },
  { numericId: '328', code: 'GY', name: 'Guiana', en: 'Guyana' },
  { numericId: '254', code: 'GF', name: 'Guiana Francesa', en: 'French Guiana' },
  { numericId: '324', code: 'GN', name: 'Guiné', en: 'Guinea' },
  { numericId: '624', code: 'GW', name: 'Guiné-Bissau', en: 'Guinea-Bissau' },
  { numericId: '226', code: 'GQ', name: 'Guiné Equatorial', en: 'Equatorial Guinea' },
  { numericId: '332', code: 'HT', name: 'Haiti', en: 'Haiti' },
  { numericId: '340', code: 'HN', name: 'Honduras', en: 'Honduras' },
  { numericId: '348', code: 'HU', name: 'Hungria', en: 'Hungary' },
  { numericId: '887', code: 'YE', name: 'Iêmen', en: 'Yemen' },
  { numericId: '238', code: 'FK', name: 'Ilhas Malvinas', en: 'Falkland Islands' },
  { numericId: '090', code: 'SB', name: 'Ilhas Salomão', en: 'Solomon Islands' },
  { numericId: '356', code: 'IN', name: 'Índia', en: 'India' },
  { numericId: '360', code: 'ID', name: 'Indonésia', en: 'Indonesia' },
  { numericId: '364', code: 'IR', name: 'Irã', en: 'Iran' },
  { numericId: '368', code: 'IQ', name: 'Iraque', en: 'Iraq' },
  { numericId: '372', code: 'IE', name: 'Irlanda', en: 'Ireland' },
  { numericId: '352', code: 'IS', name: 'Islândia', en: 'Iceland' },
  { numericId: '376', code: 'IL', name: 'Israel', en: 'Israel' },
  { numericId: '380', code: 'IT', name: 'Itália', en: 'Italy', aliases: ['it', 'ita'] },
  { numericId: '388', code: 'JM', name: 'Jamaica', en: 'Jamaica' },
  { numericId: '392', code: 'JP', name: 'Japão', en: 'Japan' },
  { numericId: '400', code: 'JO', name: 'Jordânia', en: 'Jordan' },
  { numericId: '414', code: 'KW', name: 'Kuwait', en: 'Kuwait' },
  { numericId: '418', code: 'LA', name: 'Laos', en: 'Laos' },
  { numericId: '426', code: 'LS', name: 'Lesoto', en: 'Lesotho' },
  { numericId: '428', code: 'LV', name: 'Letônia', en: 'Latvia' },
  { numericId: '422', code: 'LB', name: 'Líbano', en: 'Lebanon' },
  { numericId: '430', code: 'LR', name: 'Libéria', en: 'Liberia' },
  { numericId: '434', code: 'LY', name: 'Líbia', en: 'Libya' },
  { numericId: '440', code: 'LT', name: 'Lituânia', en: 'Lithuania' },
  { numericId: '442', code: 'LU', name: 'Luxemburgo', en: 'Luxembourg' },
  { numericId: '807', code: 'MK', name: 'Macedônia do Norte', en: 'North Macedonia', aliases: ['Macedonia'] },
  { numericId: '450', code: 'MG', name: 'Madagascar', en: 'Madagascar' },
  { numericId: '458', code: 'MY', name: 'Malásia', en: 'Malaysia' },
  { numericId: '454', code: 'MW', name: 'Malawi', en: 'Malawi' },
  { numericId: '466', code: 'ML', name: 'Mali', en: 'Mali' },
  { numericId: '470', code: 'MT', name: 'Malta', en: 'Malta' },
  { numericId: '504', code: 'MA', name: 'Marrocos', en: 'Morocco' },
  { numericId: '478', code: 'MR', name: 'Mauritânia', en: 'Mauritania' },
  { numericId: '484', code: 'MX', name: 'México', en: 'Mexico', aliases: ['mx', 'mex'] },
  { numericId: '104', code: 'MM', name: 'Mianmar', en: 'Myanmar', aliases: ['Burma'] },
  { numericId: '508', code: 'MZ', name: 'Moçambique', en: 'Mozambique' },
  { numericId: '498', code: 'MD', name: 'Moldávia', en: 'Moldova' },
  { numericId: '492', code: 'MC', name: 'Mônaco', en: 'Monaco' },
  { numericId: '496', code: 'MN', name: 'Mongólia', en: 'Mongolia' },
  { numericId: '499', code: 'ME', name: 'Montenegro', en: 'Montenegro' },
  { numericId: '516', code: 'NA', name: 'Namíbia', en: 'Namibia' },
  { numericId: '524', code: 'NP', name: 'Nepal', en: 'Nepal' },
  { numericId: '558', code: 'NI', name: 'Nicarágua', en: 'Nicaragua' },
  { numericId: '562', code: 'NE', name: 'Níger', en: 'Niger' },
  { numericId: '566', code: 'NG', name: 'Nigéria', en: 'Nigeria' },
  { numericId: '578', code: 'NO', name: 'Noruega', en: 'Norway' },
  { numericId: '540', code: 'NC', name: 'Nova Caledônia', en: 'New Caledonia' },
  { numericId: '554', code: 'NZ', name: 'Nova Zelândia', en: 'New Zealand' },
  { numericId: '512', code: 'OM', name: 'Omã', en: 'Oman' },
  { numericId: '528', code: 'NL', name: 'Países Baixos', en: 'Netherlands', aliases: ['Holanda', 'Holland', 'nl'] },
  { numericId: '275', code: 'PS', name: 'Palestina', en: 'Palestine' },
  { numericId: '591', code: 'PA', name: 'Panamá', en: 'Panama' },
  { numericId: '598', code: 'PG', name: 'Papua-Nova Guiné', en: 'Papua New Guinea' },
  { numericId: '586', code: 'PK', name: 'Paquistão', en: 'Pakistan' },
  { numericId: '600', code: 'PY', name: 'Paraguai', en: 'Paraguay', aliases: ['py'] },
  { numericId: '604', code: 'PE', name: 'Peru', en: 'Peru' },
  { numericId: '616', code: 'PL', name: 'Polônia', en: 'Poland' },
  { numericId: '630', code: 'PR', name: 'Porto Rico', en: 'Puerto Rico' },
  { numericId: '620', code: 'PT', name: 'Portugal', en: 'Portugal', aliases: ['pt', 'prt'] },
  { numericId: '404', code: 'KE', name: 'Quênia', en: 'Kenya' },
  { numericId: '417', code: 'KG', name: 'Quirguistão', en: 'Kyrgyzstan' },
  { numericId: '826', code: 'GB', name: 'Reino Unido', en: 'United Kingdom', aliases: ['UK', 'Inglaterra', 'England', 'Great Britain', 'Gra-Bretanha', 'gb'] },
  { numericId: '140', code: 'CF', name: 'República Centro-Africana', en: 'Central African Republic' },
  { numericId: '203', code: 'CZ', name: 'República Tcheca', en: 'Czechia', aliases: ['Czech Republic', 'Tchequia'] },
  { numericId: '214', code: 'DO', name: 'República Dominicana', en: 'Dominican Republic' },
  { numericId: '642', code: 'RO', name: 'Romênia', en: 'Romania' },
  { numericId: '646', code: 'RW', name: 'Ruanda', en: 'Rwanda' },
  { numericId: '643', code: 'RU', name: 'Rússia', en: 'Russia' },
  { numericId: '732', code: 'EH', name: 'Saara Ocidental', en: 'Western Sahara' },
  { numericId: '686', code: 'SN', name: 'Senegal', en: 'Senegal' },
  { numericId: '694', code: 'SL', name: 'Serra Leoa', en: 'Sierra Leone' },
  { numericId: '688', code: 'RS', name: 'Sérvia', en: 'Serbia' },
  { numericId: '702', code: 'SG', name: 'Singapura', en: 'Singapore', aliases: ['Cingapura'] },
  { numericId: '760', code: 'SY', name: 'Síria', en: 'Syria' },
  { numericId: '706', code: 'SO', name: 'Somália', en: 'Somalia' },
  { numericId: '144', code: 'LK', name: 'Sri Lanka', en: 'Sri Lanka' },
  { numericId: '729', code: 'SD', name: 'Sudão', en: 'Sudan' },
  { numericId: '728', code: 'SS', name: 'Sudão do Sul', en: 'South Sudan' },
  { numericId: '752', code: 'SE', name: 'Suécia', en: 'Sweden' },
  { numericId: '756', code: 'CH', name: 'Suíça', en: 'Switzerland', aliases: ['ch'] },
  { numericId: '740', code: 'SR', name: 'Suriname', en: 'Suriname' },
  { numericId: '764', code: 'TH', name: 'Tailândia', en: 'Thailand' },
  { numericId: '158', code: 'TW', name: 'Taiwan', en: 'Taiwan' },
  { numericId: '762', code: 'TJ', name: 'Tajiquistão', en: 'Tajikistan' },
  { numericId: '834', code: 'TZ', name: 'Tanzânia', en: 'Tanzania' },
  { numericId: '626', code: 'TL', name: 'Timor-Leste', en: 'Timor-Leste', aliases: ['East Timor'] },
  { numericId: '768', code: 'TG', name: 'Togo', en: 'Togo' },
  { numericId: '780', code: 'TT', name: 'Trinidad e Tobago', en: 'Trinidad and Tobago' },
  { numericId: '788', code: 'TN', name: 'Tunísia', en: 'Tunisia' },
  { numericId: '795', code: 'TM', name: 'Turcomenistão', en: 'Turkmenistan' },
  { numericId: '792', code: 'TR', name: 'Turquia', en: 'Turkey', aliases: ['Türkiye'] },
  { numericId: '804', code: 'UA', name: 'Ucrânia', en: 'Ukraine' },
  { numericId: '800', code: 'UG', name: 'Uganda', en: 'Uganda' },
  { numericId: '858', code: 'UY', name: 'Uruguai', en: 'Uruguay', aliases: ['uy'] },
  { numericId: '860', code: 'UZ', name: 'Uzbequistão', en: 'Uzbekistan' },
  { numericId: '548', code: 'VU', name: 'Vanuatu', en: 'Vanuatu' },
  { numericId: '862', code: 'VE', name: 'Venezuela', en: 'Venezuela' },
  { numericId: '704', code: 'VN', name: 'Vietnã', en: 'Vietnam' },
  { numericId: '894', code: 'ZM', name: 'Zâmbia', en: 'Zambia' },
  { numericId: '716', code: 'ZW', name: 'Zimbábue', en: 'Zimbabwe' },
];

export function normalizeCountryText(value: string | null | undefined): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const COUNTRIES_BY_NUMERIC_ID: Record<string, Country> = Object.fromEntries(
  COUNTRIES.map((country) => [country.numericId, country])
);

const COUNTRY_LOOKUP_MAP: Map<string, Country> = (() => {
  const map = new Map<string, Country>();
  for (const country of COUNTRIES) {
    map.set(normalizeCountryText(country.name), country);
    map.set(normalizeCountryText(country.en), country);
    map.set(normalizeCountryText(country.code), country);
    map.set(country.numericId, country);
    if (country.aliases) {
      for (const alias of country.aliases) {
        map.set(normalizeCountryText(alias), country);
      }
    }
  }
  return map;
})();

/** Resolve a stored country_region string (name, EN name, alpha-2, numeric ID, or common alias) */
export function resolveCountry(value: string | null | undefined): Country | null {
  const normalized = normalizeCountryText(value);
  if (!normalized) return null;
  return COUNTRY_LOOKUP_MAP.get(normalized) ?? null;
}

/** Return the regional indicator flag emoji for a 2-letter ISO code */
export function getCountryFlag(code: string): string {
  const upper = code.toUpperCase();
  if (upper.length !== 2) return '🌍';
  const offset = 127397;
  return String.fromCodePoint(upper.charCodeAt(0) + offset, upper.charCodeAt(1) + offset);
}

export const SORTED_COUNTRIES: Country[] = [...COUNTRIES].sort((a, b) =>
  a.name.localeCompare(b.name, 'pt-BR')
);
