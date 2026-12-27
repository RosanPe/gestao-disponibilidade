import { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, Image as ImageIcon, Loader2, RefreshCw } from 'lucide-react';
import { getAvailabilityFileContent, listAvailabilityFiles } from '@/services/documentsService';
import type { DocumentContentResponse, DocumentItem } from '@/types/domain';
import { formatFileSize } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

function base64ToBlob(base64: string, contentType: string): Blob {
  const cleaned = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: contentType || 'application/octet-stream' });
}

export function DocumentViewerPanel({
  sharepointItemId,
  caminhoPasta,
}: {
  sharepointItemId: string;
  caminhoPasta: string;
}) {
  const [files, setFiles] = useState<DocumentItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(false);

  const [selectedFile, setSelectedFile] = useState<DocumentItem | null>(null);
  const [content, setContent] = useState<DocumentContentResponse | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);

  const blobUrl = useMemo(() => {
    if (!content || content.mode !== 'base64' || !content.contentBase64) return null;
    try {
      const blob = base64ToBlob(content.contentBase64, content.contentType);
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }, [content]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const loadFiles = async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const res = await listAvailabilityFiles(sharepointItemId);
      setFiles(res.arquivos);
      setIsDemo(res.isDemo);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Erro ao consultar documentos no SharePoint.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharepointItemId]);

  const handleOpenFile = async (file: DocumentItem) => {
    setSelectedFile(file);
    setLoadingContent(true);
    setContentError(null);
    setContent(null);
    try {
      const res = await getAvailabilityFileContent(sharepointItemId, file);
      setContent(res);
    } catch (err) {
      setContentError(err instanceof Error ? err.message : 'Erro ao carregar arquivo.');
    } finally {
      setLoadingContent(false);
    }
  };

  const downloadFile = (res: DocumentContentResponse) => {
    if (!blobUrl) return;
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = res.fileName;
    link.click();
  };

  const isPreviewableImage = content?.contentType.startsWith('image/');
  const isPreviewablePdf = content?.contentType === 'application/pdf';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
        <div>
          <span className="text-slate-500">Pasta oficial no SharePoint: </span>
          <code className="font-mono font-medium text-slate-800">{caminhoPasta}</code>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={isDemo ? 'yellow' : 'blue'}>
            {isDemo ? 'Fluxo 02 simulado (DEMO)' : 'Fluxo 02 sob demanda'}
          </Badge>
          <Button variant="outline" size="sm" onClick={loadFiles} disabled={loadingList}>
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      </div>

      <Alert variant="info">
        Os documentos são consultados sob demanda via <strong>PA_DISPONIBILIDADE_ARQUIVOS</strong> e nunca são
        armazenados no Supabase. Conteúdo Base64 é convertido em memória apenas para pré-visualização temporária.
      </Alert>

      {listError && <Alert variant="danger">{listError}</Alert>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          {loadingList ? (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 p-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Consultando pasta no SharePoint…
            </div>
          ) : files.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              Nenhum documento encontrado nesta pasta.
            </div>
          ) : (
            files.map((file) => {
              const isImage = file.contentType.startsWith('image/');
              const active = selectedFile?.fileId === file.fileId;
              return (
                <button
                  key={file.fileId}
                  type="button"
                  onClick={() => handleOpenFile(file)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                    active ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isImage ? (
                      <ImageIcon className="h-5 w-5 shrink-0 text-emerald-600" />
                    ) : (
                      <FileText className="h-5 w-5 shrink-0 text-brand-700" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{file.fileName}</p>
                      <p className="text-xs text-slate-500">
                        {file.fileExtension.toUpperCase()} • {formatFileSize(file.fileSize)}
                      </p>
                    </div>
                  </div>
                  <Eye className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7">
          <div className="min-h-[300px] rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col">
            {!selectedFile && (
              <div className="flex flex-1 items-center justify-center text-center text-sm text-slate-500">
                Selecione um documento ao lado para solicitar visualização sob demanda.
              </div>
            )}

            {loadingContent && (
              <div className="flex flex-1 items-center justify-center gap-2 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin" />
                Solicitando conteúdo via Fluxo 02…
              </div>
            )}

            {contentError && <Alert variant="danger">{contentError}</Alert>}

            {content && !loadingContent && (
              <div className="flex flex-1 flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <span className="text-sm font-semibold text-slate-800">{content.fileName}</span>
                  {content.mode === 'base64' && blobUrl && (
                    <div className="flex gap-2">
                      {isPreviewablePdf && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(blobUrl, '_blank', 'noopener')}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Abrir em nova aba
                        </Button>
                      )}
                      <Button variant="outline" size="sm" onClick={() => downloadFile(content)}>
                        <Download className="h-3.5 w-3.5" />
                        Baixar
                      </Button>
                    </div>
                  )}
                </div>

                {content.mode === 'sharepoint_url' ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg bg-white border border-slate-200 p-6 text-center">
                    <FileText className="h-10 w-10 text-brand-700" />
                    <p className="text-sm font-medium text-slate-900">Arquivo grande — abertura autenticada</p>
                    <p className="max-w-md text-xs text-slate-500">
                      Para evitar transportar arquivos grandes em Base64 pela resposta HTTP, este documento é aberto
                      diretamente no SharePoint autenticado.
                    </p>
                    <Button
                      variant="default"
                      size="sm"
                      disabled={content.isDemo}
                      onClick={() => content.sharepointUrl && window.open(content.sharepointUrl, '_blank', 'noopener')}
                    >
                      <ExternalLink className="h-4 w-4" />
                      {content.isDemo ? 'Indisponível em modo DEMO' : 'Abrir no SharePoint'}
                    </Button>
                  </div>
                ) : isPreviewablePdf && blobUrl ? (
                  <iframe
                    title={content.fileName}
                    src={blobUrl}
                    className="h-[460px] w-full rounded border border-slate-200 bg-white"
                  />
                ) : isPreviewableImage && blobUrl ? (
                  <img
                    src={blobUrl}
                    alt={content.fileName}
                    className="max-h-[460px] w-full rounded border border-slate-200 bg-white object-contain"
                  />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg bg-white border border-slate-200 p-6 text-center">
                    <FileText className="h-10 w-10 text-slate-500" />
                    <p className="text-sm font-medium text-slate-900">Pré-visualização não suportada</p>
                    <p className="text-xs text-slate-500">
                      Clique em <strong>Baixar</strong> para abrir o arquivo no aplicativo correspondente.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
