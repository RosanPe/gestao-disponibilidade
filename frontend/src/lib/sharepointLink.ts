import type { Disponibilidade } from '@/types/domain';

export type SharePointFileKind = 'pdf' | 'image' | 'folder' | 'file';

export interface ResolvedSharePointFile {
  nome: string;
  url: string;
  kind: SharePointFileKind;
}

export function isSafeHttpUrl(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function inferSharePointFileKind(nameOrUrl: string, isFolder = false): SharePointFileKind {
  if (isFolder) return 'folder';
  const clean = nameOrUrl.split('?')[0].split('#')[0].toLowerCase();
  if (clean.endsWith('.pdf')) return 'pdf';
  if (/\.(png|jpe?g|webp|gif|bmp|svg|heic|tif?f)$/.test(clean)) return 'image';
  return 'file';
}

function extractFileNameFromUrl(url: string, fallback: string): string {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    if (last) {
      return decodeURIComponent(last);
    }
  } catch {
    // ignore URL parse error
  }
  return fallback;
}

export function buildSharePointDirectUrl(baseUrl?: string | null, relativePath?: string | null): string | null {
  if (!isSafeHttpUrl(baseUrl)) return null;
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const rel = (relativePath ?? '').trim();
  if (!rel) return null;
  if (rel.startsWith('http://') || rel.startsWith('https://')) {
    return isSafeHttpUrl(rel) ? rel : null;
  }

  const encodedPath = rel
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  return encodedPath ? `${cleanBase}/${encodedPath}` : cleanBase;
}

/**
 * Resolve todos os links diretos HTTPS do SharePoint associados a uma disponibilidade.
 * Nunca retorna URLs inseguras (javascript:, data:, etc.) e não faz chamadas de rede.
 */
export function resolveSharePointLinks(
  item: Pick<Disponibilidade, 'caminho_pasta' | 'link_arquivo' | 'arquivos_links'>,
  sharepointBaseUrl?: string | null,
): ResolvedSharePointFile[] {
  const results: ResolvedSharePointFile[] = [];
  const seen = new Set<string>();

  const pushUnique = (nome: string, rawUrl: string, isFolder = false) => {
    if (!isSafeHttpUrl(rawUrl)) return;
    const url = rawUrl.trim();
    if (seen.has(url)) return;
    seen.add(url);
    const finalName = nome.trim() || extractFileNameFromUrl(url, isFolder ? 'Pasta no SharePoint' : 'Arquivo');
    results.push({
      nome: finalName,
      url,
      kind: inferSharePointFileKind(finalName || url, isFolder),
    });
  };

  // 1. Lista explícita de arquivos com link direto HTTPS
  if (Array.isArray(item.arquivos_links)) {
    for (const entry of item.arquivos_links) {
      if (entry && isSafeHttpUrl(entry.url)) {
        const name = entry.nome?.trim() || extractFileNameFromUrl(entry.url, 'Anexo');
        pushUnique(name, entry.url, false);
      }
    }
  }

  // 2. Link principal (link_arquivo)
  if (results.length === 0 && isSafeHttpUrl(item.link_arquivo)) {
    const inferredName = extractFileNameFromUrl(item.link_arquivo, 'Arquivo no SharePoint');
    const looksLikeFile = /\.[a-z0-9]{2,5}($|\?|#)/i.test(inferredName);
    pushUnique(
      looksLikeFile ? inferredName : 'Pasta no SharePoint',
      item.link_arquivo,
      !looksLikeFile,
    );
  }

  // 3. caminho_pasta já é uma URL absoluta HTTPS
  if (results.length === 0 && isSafeHttpUrl(item.caminho_pasta)) {
    pushUnique('Pasta no SharePoint', item.caminho_pasta, true);
  }

  // 4. Combina sharepointBaseUrl + caminho_pasta relativo
  if (results.length === 0 && item.caminho_pasta && !isSafeHttpUrl(item.caminho_pasta)) {
    const combined = buildSharePointDirectUrl(sharepointBaseUrl, item.caminho_pasta);
    if (combined) {
      pushUnique('Pasta no SharePoint', combined, true);
    }
  }

  return results;
}
