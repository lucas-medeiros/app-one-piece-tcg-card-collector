import { formatMoney } from '../domain/money';
import type { CardType, Condition, Priority, SealedKind, SetKind, VariantKind, WishlistItem } from '../domain/types';

export const SET_KIND: Record<SetKind, string> = { booster: 'Boosters', extra: 'Extra boosters', premium: 'Premium boosters', starter: 'Starter decks', promo: 'Promos e eventos' };
export const VARIANT: Record<VariantKind, string> = {
  base: 'Comum', parallel: 'Arte alternativa', manga: 'Manga rare', sp: 'SP', treasure: 'Treasure rare', foil: 'Foil especial', reprint: 'Reimpressão', promo: 'Promo', serial: 'Numerada',
};
export const TYPE: Record<CardType, string> = { Leader: 'Leader', Character: 'Character', Event: 'Event', Stage: 'Stage', 'DON!!': 'DON!!', Other: 'Outro' };
export const COLOR: Record<string, string> = { Red: 'Vermelho', Green: 'Verde', Blue: 'Azul', Purple: 'Roxo', Black: 'Preto', Yellow: 'Amarelo' };
export const CONDITION: Record<Condition, string> = { NM: 'Near Mint', LP: 'Lightly Played', MP: 'Moderately Played', HP: 'Heavily Played', DMG: 'Danificada' };
export const PRIORITY: Record<Priority, string> = { 1: 'Alta', 2: 'Média', 3: 'Baixa' };
export const SEALED: Record<SealedKind, string> = { pack: 'Boosters e packs', box: 'Boxes e displays', case: 'Cases', deck: 'Decks', other: 'Outros' };
export const RARITIES = ['L', 'C', 'UC', 'R', 'SR', 'SEC', 'TR', 'PR', 'DON!!'];

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;
export const date = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('pt-BR');
export const dateTime = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const wishTarget = (w: WishlistItem, hit: boolean) =>
  w.targetPrice === null ? 'Sem preço-alvo' : `${hit ? 'Chegou ao alvo de' : 'Alvo de'} ${formatMoney(w.targetPrice, w.currency)}`;
