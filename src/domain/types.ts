/** Catálogo: dados públicos, substituídos por inteiro a cada sincronização. */
export type SetKind = 'booster' | 'extra' | 'premium' | 'starter' | 'promo';
export type Language = 'EN' | 'JP';

export interface CardSet {
  id: string;
  code: string;
  name: string;
  kind: SetKind;
  releaseDate: string; // AAAA-MM-DD
  language: Language;
  /** Prefixos de código próprios do set (OP14-EB04 tem dois). Vazio: todo código conta no set básico. */
  ownPrefixes: string[];
}

export type CardType = 'Leader' | 'Character' | 'Event' | 'Stage' | 'DON!!' | 'Other';

/** Atributos de jogo, comuns a todas as impressões de um código. */
export interface Card {
  code: string;
  /** false para DON!! e brindes sem número impresso; ficam fora do set básico. */
  numbered: boolean;
  name: string;
  type: CardType;
  colors: string[];
  cost: number | null;
  life: number | null;
  power: number | null;
  counter: number | null;
  attributes: string[];
  traits: string[];
  text: string;
  keywords: string[];
}

export type VariantKind = 'base' | 'parallel' | 'manga' | 'sp' | 'treasure' | 'foil' | 'reprint' | 'promo' | 'serial';
export type Finish = 'normal' | 'foil';

export interface Printing {
  id: string;
  cardCode: string;
  setId: string;
  kind: VariantKind;
  /** Nome da variante como a fonte publica, ex.: "Alternate Art". Vazio na versão comum. */
  label: string;
  rarity: string;
  /** Acabamentos conhecidos. Vazio quando a fonte ainda não informou. */
  finishes: Finish[];
  /** Identificador usado nos modelos de URL de imagem; null quando não há imagem. */
  imageId: string | null;
  externalIds: { tcgplayer?: number };
}

export interface Catalog {
  schema: 1;
  sets: CardSet[];
  cards: Card[];
  printings: Printing[];
  /** Modelos de URL com {id}. */
  images: { small: string; medium: string; large: string };
}

export interface PriceFile {
  schema: 1;
  source: string;
  updatedAt: string;
  currency: 'USD';
  values: Record<string, Partial<Record<Finish, number>>>;
}

export interface Manifest {
  schema: 1;
  source: { name: string; url: string; sample?: boolean };
  sourceUpdatedAt: string;
  generatedAt: string;
  catalog: { file: string; hash: string };
  prices: { file: string; hash: string };
  counts: { sets: number; cards: number; printings: number; priced: number };
}

/** Coleção: dados do usuário, em outro banco. A sincronização do catálogo não escreve aqui. */
export const CONDITIONS = ['NM', 'LP', 'MP', 'HP', 'DMG'] as const;
export type Condition = (typeof CONDITIONS)[number];
export const GRADERS = ['PSA', 'BGS', 'CGC'] as const;
export type Grader = (typeof GRADERS)[number];
export const CURRENCIES = ['BRL', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const LANGUAGES = ['EN', 'JP'] as const;

export interface CollectionItem {
  id: string;
  printingId: string;
  /** Cópia dos dados da carta, para a coleção continuar legível se a fonte mudar ou sumir. */
  snapshot: { code: string; name: string; label: string; setCode: string };
  quantity: number;
  language: Language;
  finish: Finish | null;
  condition: Condition;
  grading: { company: Grader; grade: number } | null;
  /** Preço pago por cópia. */
  pricePaid: number | null;
  currency: Currency;
  acquiredAt: string | null; // AAAA-MM-DD
  location: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  theme: 'auto' | 'light' | 'dark';
  currency: Currency;
  /** Reais por dólar, informado à mão. null: preços só em USD. */
  usdBrl: number | null;
  /** Cópias de cada impressão que não entram na lista de troca. */
  keepCopies: number;
  progressMode: 'basic' | 'master';
  lastBackupAt: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto', currency: 'BRL', usdBrl: null, keepCopies: 1, progressMode: 'basic', lastBackupAt: null,
};
