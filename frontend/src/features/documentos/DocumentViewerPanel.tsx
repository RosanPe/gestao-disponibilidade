import { useEffect, useState } from 'react';
import { ExternalLink, Eye, FileText, Image as ImageIcon, Loader2, RefreshCw } from 'lucide-react';
import { getAvailabilityFileContent, listAvailabilityFiles } from '@/services/documentsService';
import type { DocumentContentResponse, DocumentItem } from '@/types/domain';
import { formatFileSize } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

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

  const downloadDataUrl = (res: DocumentContentResponse) => {
    if (!res.contentBase64) return;
    const link = document.createElement('a');
    link.href = `data:${res.contentType};base64,${res.contentBase64}`;
    link.download = res.fileName;
    link.click();
  };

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
        armazenados no Supabase. Conteúdo Base64 é utilizado apenas em memória para pré-visualização temporária.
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
                  {content.mode === 'base64' && content.contentBase64 && (
                    <Button variant="outline" size="sm" onClick={() => downloadDataUrl(content)}>
                      Baixar
                    </Button>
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
                ) : content.contentType === 'application/pdf' ? (
                  <iframe
                    title={content.fileName}
                    src={`data:application/pdf;base64,${content.contentBase64}`}
                    className="h-[420px] w-full rounded border border-slate-200 bg-white"
                  />
                ) : (
                  <img
                    src={`data:${content.contentType};base64,${content.contentBase64}`}
                    alt={content.fileName}
                    className="max-h-[420px] w-full rounded border border-slate-200 bg-white object-contain"
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
