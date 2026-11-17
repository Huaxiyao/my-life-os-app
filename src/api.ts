import type { AppData, Collection } from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `请求失败（${response.status}）`);
  return result as T;
}

export const getState = () => request<AppData>('/api/state');
export const createItem = <T,>(module: Collection, item: unknown) =>
  request<T>(`/api/${module}`, { method: 'POST', body: JSON.stringify(item) });
export const updateItem = <T,>(module: Collection, id: string, patch: unknown) =>
  request<T>(`/api/${module}/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(patch) });
export const deleteItem = (module: Collection, id: string) =>
  request<{ ok: boolean }>(`/api/${module}/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const importBackup = (payload: unknown) => request<AppData>('/api/import', {
  method: 'POST', body: JSON.stringify(payload),
});
export const getExport = () => request<unknown>('/api/export');
