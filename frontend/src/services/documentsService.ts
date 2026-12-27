import { isSupabaseConfigured, supabase } from './supabaseClient';
import { DEMO_DOCUMENTS } from './demoData';
import type { DocumentContentResponse, DocumentItem } from '@/types/domain';

// Limite ilustrativo para preview em Base64 temporário (arquivos maiores abrem autenticados no SharePoint)
const INLINE_PREVIEW_MAX_BYTES = 5 * 1024 * 1024;

function buildDemoSvgDataBase64(label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
    <rect width="800" height="450" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="0" y="0" width="800" height="64" fill="#1d4ed8"/>
    <text x="32" y="40" fill="#ffffff" font-family="Arial, sans-serif" font-size="20" font-weight="bold">DEMONSTRAÇÃO — Documento no SharePoint</text>
    <text x="32" y="130" fill="#0f172a" font-family="Arial, sans-serif" font-size="22" font-weight="bold">${label}</text>
    <text x="32" y="170" fill="#475569" font-family="Arial, sans-serif" font-size="16">Visualização temporária sob demanda (Fluxo 02 — PA_DISPONIBILIDADE_ARQUIVOS).</text>
    <text x="32" y="205" fill="#475569" font-family="Arial, sans-serif" font-size="16">Nenhum arquivo ou conteúdo Base64 é persistido no Supabase.</text>
    <rect x="32" y="250" width="736" height="150" rx="8" fill="#eff6ff" stroke="#bfdbfe"/>
    <text x="56" y="305" fill="#1e40af" font-family="Arial, sans-serif" font-size="16" font-weight="bold">Ambiente de Protótipo</text>
    <text x="56" y="340" fill="#1e3a8a" font-family="Arial, sans-serif" font-size="14">Configure POWER_AUTOMATE_FILES_URL nos secrets do Supabase para listar e abrir</text>
    <text x="56" y="365" fill="#1e3a8a" font-family="Arial, sans-serif" font-size="14">documentos reais diretamente da biblioteca do SharePoint.</text>
  </svg>`;
  return btoa(unescape(encodeURIComponent(svg)));
}

async function extractFunctionError(error: unknown, fallback: string, functionName: string): Promise<string> {
  const err = error as { message?: string; context?: Response };
  if (err?.context && typeof err.context.json === 'function') {
    try {
      const body = (await err.context.json()) as { erro?: string; message?: string };
      if (body.erro || body.message) return body.erro ?? body.message!;
    } catch {
      // ignore non-JSON body
    }
  }
  const msg = err?.message ?? fallback;
  if (msg.includes('Failed to send a request to the Edge Function')) {
    return `A Edge Function "${functionName}" ainda não está publicada no Supabase ou POWER_AUTOMATE_FILES_URL não foi configurado.`;
  }
  return msg;
}

export async function listAvailabilityFiles(sharepointItemId: string): Promise<{
  arquivos: DocumentItem[];
  isDemo: boolean;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      arquivos: DEMO_DOCUMENTS[sharepointItemId] ?? [],
      isDemo: true,
    };
  }

  const { data, error } = await supabase.functions.invoke<{ sucesso: boolean; arquivos: DocumentItem[] }>(
    'get-availability-files',
    {
      body: { sharepointItemId },
    },
  );
  if (error) {
    throw new Error(
      await extractFunctionError(
        error,
        'Erro ao listar arquivos da pasta no SharePoint.',
        'get-availability-files',
      ),
    );
  }
  if (!data) throw new Error('Resposta vazia ao listar documentos.');
  return { arquivos: data.arquivos ?? [], isDemo: false };
}

export async function getAvailabilityFileContent(
  sharepointItemId: string,
  file: DocumentItem,
): Promise<DocumentContentResponse> {
  if (!isSupabaseConfigured || !supabase) {
    if (file.fileSize > INLINE_PREVIEW_MAX_BYTES) {
      return {
        sucesso: true,
        mode: 'sharepoint_url',
        fileName: file.fileName,
        contentType: file.contentType,
        sharepointUrl: '#sharepoint-demo',
        isDemo: true,
      };
    }

    return {
      sucesso: true,
      mode: 'base64',
      fileName: file.fileName,
      contentType: 'image/svg+xml',
      contentBase64: buildDemoSvgDataBase64(file.fileName),
      isDemo: true,
    };
  }

  const { data, error } = await supabase.functions.invoke<DocumentContentResponse>('get-file-content', {
    body: {
      sharepointItemId,
      fileId: file.fileId,
      fileName: file.fileName,
      caminhoArquivo: file.caminhoArquivo,
    },
  });
  if (error) {
    throw new Error(
      await extractFunctionError(error, 'Erro ao obter conteúdo do documento.', 'get-file-content'),
    );
  }
  if (!data) throw new Error('Resposta vazia ao carregar conteúdo do arquivo.');
  return { ...data, isDemo: false };
}
