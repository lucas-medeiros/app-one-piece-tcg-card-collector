import { useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

/** Carta aberta vive na URL (?carta=…): o botão voltar do celular fecha o painel e a grade atrás não perde a posição. */
export function useCardParam() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const open = useCallback((id: string) => setParams((p) => { p.set('carta', id); return p; }, { state: { inApp: true } }), [setParams]);
  const swap = useCallback((id: string) => setParams((p) => { p.set('carta', id); return p; }, { replace: true, state: { inApp: true } }), [setParams]);
  const close = useCallback(() => {
    if (history.state?.usr?.inApp) void navigate(-1);
    else setParams((p) => { p.delete('carta'); return p; }, { replace: true });
  }, [navigate, setParams]);
  return { id: params.get('carta'), open, swap, close };
}
