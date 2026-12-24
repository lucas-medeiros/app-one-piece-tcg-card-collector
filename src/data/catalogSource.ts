import type { Catalog, Manifest, PriceFile, PriceHistory } from '../domain/types';
import { assertCatalog, assertHistory, assertManifest, assertPrices } from '../domain/validate';

/** Única porta de entrada do catálogo no app. Trocar de fonte é escrever outra implementação desta interface. */
export interface CatalogSource {
  manifest(): Promise<Manifest>;
  catalog(m: Manifest): Promise<Catalog>;
  prices(m: Manifest): Promise<PriceFile>;
  /** Só é chamado quando o manifesto anuncia um histórico. */
  history(m: Manifest): Promise<PriceHistory>;
}

/** Lê os JSON estáticos gerados por scripts/catalog/build.ts e publicados junto com o app. */
export class StaticCatalogSource implements CatalogSource {
  constructor(private base: string) {}

  private async json(path: string, init?: RequestInit): Promise<unknown> {
    const r = await fetch(`${this.base}${path}`, init);
    if (!r.ok) throw new Error(`O catálogo respondeu com erro ${r.status}`);
    return r.json();
  }
  async manifest() {
    const v = await this.json('manifest.json', { cache: 'no-cache' });
    assertManifest(v);
    return v;
  }
  async catalog(m: Manifest) {
    const v = await this.json(`${m.catalog.file}?v=${m.catalog.hash}`);
    assertCatalog(v);
    return v;
  }
  async prices(m: Manifest) {
    const v = await this.json(`${m.prices.file}?v=${m.prices.hash}`);
    assertPrices(v);
    return v;
  }
  async history(m: Manifest) {
    const v = await this.json(`${m.history!.file}?v=${m.history!.hash}`);
    assertHistory(v);
    return v;
  }
}
