import { useEffect, useRef, useState, useCallback } from 'react';

export async function rpc(action, params) {
  if (!window.afia) throw new Error('Afia bridge not available (run inside the desktop app)');
  const res = await window.afia.rpc(action, params);
  if (!res || !res.ok) throw new Error((res && res.error) || 'request failed');
  return res.data;
}

export function useRpc(action, params, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const seq = useRef(0);
  const paramsKey = JSON.stringify(params || {});

  const load = useCallback(async () => {
    const my = ++seq.current;
    setState((s) => ({ ...s, loading: true }));
    try {
      const data = await rpc(action, params || {});
      if (my === seq.current) setState({ data, loading: false, error: null });
    } catch (e) {
      if (my === seq.current) setState({ data: null, loading: false, error: e.message || String(e) });
    }
  }, [action, paramsKey, ...deps]);

  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
