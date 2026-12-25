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

export type SealedKind = 'pack' | 'box' | 'case' | 'deck' | 'other';

/** Produto fechado. O nome fica como a fonte publica. */
export interface SealedProduct { id: string; name: string; setId: string; kind: SealedKind; imageId: string | null }

export interface Catalog {
  schema: 1;
  sets: CardSet[];
  cards: Card[];
  printings: Printing[];
  /** Ausente em catálogos guardados antes da Fase 2. */
  sealed?: SealedProduct[];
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

/** Preços passados em USD, em datas escolhidas (não diárias). Chave: id, ou "id|foil" quando a impressão existe nos dois acabamentos. */
export interface PriceHistory {
  schema: 1;
  /** Da mais antiga à mais nova, sempre antes da data dos preços atuais. */
  dates: string[];
  usdBrl: (number | null)[];
  values: Record<string, (number | null)[]>;
}

/** Reais por dólar, com a data da cotação. */
export interface FxRate { usdBrl: number; date: string; source: string }

export interface Manifest {
  schema: 1;
  source: { name: string; url: string; sample?: boolean };
  sourceUpdatedAt: string;
  generatedAt: string;
  catalog: { file: string; hash: string };
  prices: { file: string; hash: string };
  history?: { file: string; hash: string };
  fx?: FxRate;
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

/** Cópia dos dados da carta, para a coleção continuar legível se a fonte mudar ou sumir. */
export interface CardSnapshot { code: string; name: string; label: string; setCode: string }

export interface CollectionItem {
  id: string;
  printingId: string;
  snapshot: CardSnapshot;
  quantity: number;
  language: Language;
  finish: Finish | null;
  condition: Condition;
  grading: { company: Grader; grade: number } | null;
  /** Preço pago por cópia. */
  pricePaid: number | null;
  currency: Currency;
  acquiredAt: string | null; // AAAA-MM-DD
  /** Valor atual de cada cópia deste lote em reais, informado à mão. Serve para graduadas e japonesas, que a fonte não cobre. */
  valueBrl: number | null;
  location: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface SealedItem {
  id: string;
  productId: string;
  snapshot: { name: string; setCode: string };
  quantity: number;
  pricePaid: number | null;
  currency: Currency;
  acquiredAt: string | null;
  location: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

/** Preço em reais informado à mão para uma impressão ou produto; vale no lugar do preço de mercado. */
export interface ManualPrice { id: string; brl: number; updatedAt: string }

export type Priority = 1 | 2 | 3;
export interface WishlistItem {
  printingId: string;
  snapshot: CardSnapshot;
  priority: Priority;
  targetPrice: number | null;
  currency: Currency;
  note: string;
  createdAt: string;
  /** Ausente em registros anteriores à sincronização. */
  updatedAt?: string;
}

export interface BinderSlot { printingId: string; code: string; name: string }
export interface Binder {
  id: string;
  name: string;
  cols: 3 | 4;
  /** Bolsos de todas as páginas em sequência; o tamanho é sempre múltiplo de cols × 3. */
  slots: (BinderSlot | null)[];
  createdAt: string;
  updatedAt: string;
}

export interface DeckCard { code: string; name: string; quantity: number }
/** Deck guarda códigos, não variantes: para jogar, qualquer arte da carta serve. */
export interface Deck {
  id: string;
  name: string;
  format: 'standard' | 'extra';
  leader: { code: string; name: string } | null;
  cards: DeckCard[];
  note: string;
  createdAt: string;
  updatedAt: string;
}

export const RESULTS = ['win', 'loss', 'draw'] as const;
export type MatchResult = (typeof RESULTS)[number];
/** Uma partida jogada. Guarda nome e Leader do deck naquele dia, para o registro sobreviver à exclusão dele. */
export interface Match {
  id: string;
  deckId: string;
  deck: { name: string; leader: Deck['leader'] };
  /** Leader do adversário. */
  opponent: { code: string; name: string } | null;
  result: MatchResult;
  /** Se o usuário começou jogando; null quando não anotou. */
  first: boolean | null;
  date: string; // AAAA-MM-DD
  note: string;
  createdAt: string;
  updatedAt?: string;
}

/** O que muda numa venda depois de registrada. */
export interface SaleTerms {
  /** Recebido por cópia, antes das taxas. */
  price: number;
  currency: Currency;
  /** Taxas e frete pagos pelo vendedor, na venda toda. */
  fees: number;
  date: string; // AAAA-MM-DD
  note: string;
}
/**
 * Cópias que saíram da coleção por venda. `lot` é o lote como estava, com a quantidade vendida:
 * dele saem o custo e, se a venda for desfeita, a carta de volta.
 */
export type Sale = SaleTerms & {
  id: string;
  /** Reais por dólar no dia do registro. O lucro da venda não muda com o dólar de amanhã. */
  usdBrl: number | null;
  createdAt: string;
  updatedAt: string;
} & ({ kind: 'card'; lot: CollectionItem } | { kind: 'sealed'; lot: SealedItem });

/** Uma carta que saiu de uma abertura. `usd` é o preço por cópia quando ela foi anotada. */
export interface OpenedCard { printingId: string; finish: Finish | null; snapshot: CollectionItem['snapshot']; quantity: number; usd: number | null; split: CostSplit | null }
/** Parte do preço do produto que coube a cada cópia, e os lotes da coleção que a receberam como preço pago. */
export interface CostSplit { paid: number; quantity: number; lots: string[] }
/** O que muda numa abertura depois de registrada. `pricePaid` é por unidade aberta. */
export type OpeningTerms = Pick<SealedItem, 'pricePaid' | 'currency' | 'note'> & { date: string };
export interface Opening extends OpeningTerms {
  id: string;
  productId: string;
  snapshot: SealedItem['snapshot'];
  quantity: number;
  /** Reais por dólar no dia do registro. */
  usdBrl: number | null;
  /** As cartas anotadas também entram na coleção. */
  collect: boolean;
  /** Lote de selados de onde saiu, com a quantidade aberta; null se foi comprado e aberto na hora. */
  sealed: SealedItem | null;
  cards: OpenedCard[];
  createdAt: string;
  updatedAt: string;
}

/** Retrato do dia. Guarda as duas moedas com o câmbio daquele dia. */
export interface PortfolioDay { date: string; brl: number | null; usd: number | null; costBrl: number | null; costUsd: number | null; copies: number }

/** Tudo o que é do usuário e entra no backup. */
export interface UserData { items: CollectionItem[]; sealed: SealedItem[]; wishlist: WishlistItem[]; binders: Binder[]; decks: Deck[]; matches: Match[]; sales: Sale[]; openings: Opening[]; manual: ManualPrice[]; days: PortfolioDay[] }

export interface Settings {
  theme: 'auto' | 'light' | 'dark';
  currency: Currency;
  /** Reais por dólar, informado à mão. null: usa o câmbio que vem com o catálogo. */
  usdBrl: number | null;
  /** Cópias de cada impressão que não entram na lista de troca. */
  keepCopies: number;
  progressMode: 'basic' | 'master';
  lastBackupAt: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto', currency: 'BRL', usdBrl: null, keepCopies: 1, progressMode: 'basic', lastBackupAt: null,
};
