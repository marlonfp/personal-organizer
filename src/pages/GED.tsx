import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import {
  Plus, Trash2, Edit, X,
  Paperclip, Download, Folder,
  Image, FileText, FilePlus, Eye
} from 'lucide-react';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const BUCKET_NAME = 'ged-documents';
const SIGNED_URL_EXPIRES_IN = 3600; // 1 hora
const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB
const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

const FILE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  pdf: FileText,
  doc: FileText,
  docx: FileText,
  xls: FileText,
  xlsx: FileText,
  ppt: FileText,
  pptx: FileText,
  jpg: Image,
  jpeg: Image,
  png: Image,
  gif: Image,
  webp: Image,
  txt: FileText,
  zip: FilePlus,
  rar: FilePlus,
  default: Paperclip,
};

function getFileIcon(fileType: string, fileName?: string) {
  const extFromName = fileName?.split('.').pop()?.toLowerCase() || '';
  const extFromType = fileType.split('/').pop()?.toLowerCase() || '';
  return FILE_ICONS[extFromName] || FILE_ICONS[extFromType] || FILE_ICONS.default;
}

function sanitizeStorageFileName(fileName: string): string {
  return fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
}

function parseTagsInput(raw: string): string[] {
  return raw
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}

function formatUploadDate(value: string): string {
  const parsed = parseISO(value);
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy', { locale: ptBR }) : '—';
}

function Input({
  label,
  error,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <div className="space-y-1.5">
      <label className="label">{label}</label>
      <input
        className={`input ${className || ''} ${error ? 'border-rose-500/50 focus:ring-rose-500' : ''}`}
        {...props}
      />
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

interface SelectProps<T extends string = string> {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T | string;
  onValueChange: (value: T) => void;
  error?: string;
}

function Select<T extends string = string>({
  label,
  options,
  value,
  onValueChange,
  error,
  className,
  ...props
}: SelectProps<T> & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'>) {
  return (
    <div className="space-y-1.5">
      <label className="label">{label}</label>
      <select
        value={value}
        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onValueChange(e.target.value as T)}
        className={`input ${className || ''} ${error ? 'border-rose-500/50 focus:ring-rose-500' : ''}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

interface GedDocument {
  id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  storage_path: string;
  tags: string[] | null;
  folder_path: string | null;
  uploaded_at: string;
  updated_at: string;
  is_public: boolean;
  expires_at: string | null;
}

export function GED() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [documents, setDocuments] = useState<GedDocument[]>([]);
  const [allFolders, setAllFolders] = useState<string[]>([]);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTagsInput, setFilterTagsInput] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [filterFolder, setFilterFolder] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Modais
  const [uploadModal, setUploadModal] = useState(false);
  const [editModal, setEditModal] = useState<GedDocument | null>(null);
  const [previewModal, setPreviewModal] = useState<GedDocument | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);

  // Estado do Upload
  const [uploadProgress, setUploadProgress] = useState<{ progress: number; uploading: boolean }>({
    progress: 0,
    uploading: false,
  });
  const [selectedFiles, setSelectedFiles] = useState<FileList | null>(null);
  const [uploadTagsInput, setUploadTagsInput] = useState('');
  const [uploadFolderInput, setUploadFolderInput] = useState('');

  // Estado da Edição
  const [editTagsInput, setEditTagsInput] = useState('');
  const [editFolderInput, setEditFolderInput] = useState('');

  const loadFolders = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('ged_documents')
      .select('folder_path')
      .eq('user_id', user.id)
      .not('folder_path', 'is', null);

    if (error || !data) return;
    const unique = [...new Set(data.map((row) => row.folder_path).filter((f): f is string => Boolean(f)))].sort(
      (a, b) => a.localeCompare(b, 'pt-BR')
    );
    setAllFolders(unique);
  }, [user]);

  const loadDocuments = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      let query = supabase
        .from('ged_documents')
        .select('*')
        .eq('user_id', user.id)
        .order('uploaded_at', { ascending: false });

      if (searchQuery.trim()) {
        query = query.ilike('file_name', `%${searchQuery.trim()}%`);
      }

      if (selectedTags.length > 0) {
        query = query.contains('tags', selectedTags);
      }

      if (filterFolder) {
        query = query.eq('folder_path', filterFolder);
      }

      const { data, error } = await query;
      if (error) throw error;

      const rows = (data || []) as GedDocument[];
      const filteredByTags =
        selectedTags.length > 0
          ? rows.filter((doc) => selectedTags.every((tag) => (doc.tags || []).includes(tag)))
          : rows;

      setDocuments(filteredByTags);
    } catch (error) {
      console.error('Error loading documents:', error);
    } finally {
      setLoading(false);
    }
  }, [user, searchQuery, selectedTags, filterFolder]);

  useEffect(() => {
    if (!user) return;
    loadDocuments();
  }, [user, loadDocuments]);

  useEffect(() => {
    if (!user) return;
    loadFolders();
  }, [user, loadFolders]);

  // Gerar URLs assinadas em lote para miniaturas de imagem (bucket privado)
  useEffect(() => {
    let cancelled = false;
    const imagePaths = documents
      .filter((doc) => IMAGE_MIME_TYPES.includes(doc.file_type) && doc.storage_path)
      .map((doc) => doc.storage_path);

    if (imagePaths.length === 0) return;

    (async () => {
      const { data, error } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrls(imagePaths, SIGNED_URL_EXPIRES_IN);

      if (cancelled || error || !data) return;

      const nextMap: Record<string, string> = {};
      for (const item of data) {
        if (item.path && item.signedUrl) {
          nextMap[item.path] = item.signedUrl;
        }
      }
      setThumbnailUrls(nextMap);
    })();

    return () => {
      cancelled = true;
    };
  }, [documents]);

  // Gerar URL assinada ao abrir o modal de preview
  useEffect(() => {
    if (!previewModal) return;

    const canPreview =
      previewModal.file_type === 'application/pdf' ||
      IMAGE_MIME_TYPES.includes(previewModal.file_type);

    if (!canPreview) return;

    let cancelled = false;

    (async () => {
      const { data, error } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrl(previewModal.storage_path, SIGNED_URL_EXPIRES_IN);

      if (cancelled) return;
      setPreviewLoading(false);

      if (error || !data?.signedUrl) {
        setPreviewUrl(null);
        setPreviewError('Não foi possível carregar a pré-visualização do arquivo.');
        return;
      }

      setPreviewUrl(data.signedUrl);
    })();

    return () => {
      cancelled = true;
    };
  }, [previewModal]);

  const openPreviewModal = (doc: GedDocument) => {
    const canPreview =
      doc.file_type === 'application/pdf' || IMAGE_MIME_TYPES.includes(doc.file_type);
    setPreviewUrl(null);
    setPreviewError(null);
    setPreviewLoading(canPreview);
    setPreviewModal(doc);
  };

  const closePreviewModal = () => {
    setPreviewModal(null);
    setPreviewUrl(null);
    setPreviewError(null);
    setPreviewLoading(false);
  };

  const getSignedUrl = async (storagePath: string, downloadFileName?: string): Promise<string> => {
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .createSignedUrl(
        storagePath,
        SIGNED_URL_EXPIRES_IN,
        downloadFileName ? { download: downloadFileName } : undefined
      );

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || 'Não foi possível gerar link de acesso');
    }
    return data.signedUrl;
  };

  const resetUploadModal = () => {
    setUploadModal(false);
    setSelectedFiles(null);
    setUploadTagsInput('');
    setUploadFolderInput('');
  };

  const openEditModal = (doc: GedDocument) => {
    setEditTagsInput((doc.tags || []).join(', '));
    setEditFolderInput(doc.folder_path || '');
    setEditModal(doc);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFiles || selectedFiles.length === 0 || !user || uploadProgress.uploading) return;

    const files = Array.from(selectedFiles);
    setUploadProgress({ progress: 0, uploading: true });

    try {
      const tags = parseTagsInput(uploadTagsInput);
      const folderPath = uploadFolderInput.trim() || null;
      let completed = 0;

      for (const file of files) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          throw new Error(`Arquivo "${file.name}" excede o limite de 50MB`);
        }

        const fileExt = file.name.split('.').pop()?.toLowerCase() || '';
        const fileType = file.type || `application/${fileExt || 'octet-stream'}`;
        const safeName = sanitizeStorageFileName(file.name);
        const filePath = `${user.id}/${Date.now()}-${completed}-${safeName}`;

        const { data: uploadData, error: uploadError } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(filePath, file);

        if (uploadError) throw uploadError;

        const nowIso = new Date().toISOString();
        const { error: dbError } = await supabase.from('ged_documents').insert({
          user_id: user.id,
          file_name: file.name,
          file_type: fileType,
          file_size: file.size,
          storage_path: uploadData.path,
          tags,
          folder_path: folderPath,
          uploaded_at: nowIso,
          updated_at: nowIso,
        });

        if (dbError) {
          // Evita arquivo órfão no storage se a gravação no banco falhar
          await supabase.storage.from(BUCKET_NAME).remove([uploadData.path]);
          throw dbError;
        }

        completed += 1;
        setUploadProgress({
          progress: Math.round((completed / files.length) * 100),
          uploading: true,
        });
      }

      resetUploadModal();
      await Promise.all([loadDocuments(), loadFolders()]);
    } catch (error: unknown) {
      console.error('Upload error:', error);
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
      alert(`Erro no upload: ${message}`);
    } finally {
      setUploadProgress({ progress: 0, uploading: false });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { data: documentData, error: fetchError } = await supabase
        .from('ged_documents')
        .select('storage_path')
        .eq('id', id)
        .single();

      if (fetchError) throw fetchError;

      if (documentData?.storage_path) {
        const { error: storageError } = await supabase.storage
          .from(BUCKET_NAME)
          .remove([documentData.storage_path]);

        if (storageError) throw storageError;
      }

      const { error: dbError } = await supabase.from('ged_documents').delete().eq('id', id);
      if (dbError) throw dbError;

      await Promise.all([loadDocuments(), loadFolders()]);
    } catch (error: unknown) {
      console.error('Delete error:', error);
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
      alert(`Erro ao excluir: ${message}`);
    }
  };

  const handleUpdate = async (id: string, updates: Partial<GedDocument>) => {
    try {
      const { error } = await supabase
        .from('ged_documents')
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (error) throw error;

      setEditModal(null);
      await Promise.all([loadDocuments(), loadFolders()]);
    } catch (error: unknown) {
      console.error('Update error:', error);
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
      alert(`Erro ao atualizar: ${message}`);
    }
  };

  const handleOpenInNewTab = async (doc: GedDocument) => {
    try {
      const url = await getSignedUrl(doc.storage_path);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      alert('Erro ao gerar link de visualização');
    }
  };

  const handleDownload = async (doc: GedDocument) => {
    try {
      const url = await getSignedUrl(doc.storage_path, doc.file_name);
      window.location.href = url;
    } catch {
      alert('Erro ao gerar link de download');
    }
  };

  const hasActiveFilters = Boolean(searchQuery.trim() || selectedTags.length > 0 || filterFolder);
  const currentMonthCount = documents.filter((doc) => {
    const uploadDate = parseISO(doc.uploaded_at);
    if (!isValid(uploadDate)) return false;
    const now = new Date();
    return uploadDate.getMonth() === now.getMonth() && uploadDate.getFullYear() === now.getFullYear();
  }).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <svg className="w-8 h-8 text-zinc-500 animate-spin" viewBox="0 0 24 24">
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3"
            fill="none"
            strokeDasharray="62.83"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            GED - Gerenciamento de Documentos
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Armazene, organize e encontre seus documentos importantes
          </p>
        </div>
        <div className="flex items-end gap-2">
          <Select
            label="Visualização"
            options={[
              { value: 'grid', label: 'Grid' },
              { value: 'list', label: 'Lista' },
            ]}
            value={viewMode}
            onValueChange={(v: string) => setViewMode(v as 'grid' | 'list')}
            className="w-32"
          />
          <button
            onClick={() => {
              setSelectedFiles(null);
              setUploadTagsInput('');
              setUploadFolderInput('');
              setUploadModal(true);
            }}
            className="btn-primary gap-2"
          >
            <Plus className="w-4 h-4" />
            Upload de Arquivo
          </button>
        </div>
      </header>

      {/* Busca e Filtros */}
      <div className="elevated p-4">
        <div className="flex flex-wrap gap-3 items-end">
          <Input
            label="Buscar por nome"
            placeholder="Digite o nome do arquivo..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-56"
          />
          <Select<string>
            label="Pasta"
            options={[
              { value: '', label: 'Todas' },
              ...allFolders.map((folder) => ({ value: folder, label: folder })),
            ]}
            value={filterFolder ?? ''}
            onValueChange={(v: string) => setFilterFolder(v === '' ? null : v)}
            className="w-48"
          />
          <Input
            label="Filtrar por tags"
            placeholder="ex: trabalho, pessoal"
            value={filterTagsInput}
            onChange={(e) => setFilterTagsInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setSelectedTags(parseTagsInput(filterTagsInput));
                setFilterTagsInput('');
              }
            }}
            className="w-52"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedTags(parseTagsInput(filterTagsInput));
                setFilterTagsInput('');
              }}
              className="btn-secondary text-xs"
            >
              Aplicar Tags
            </button>
            {selectedTags.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedTags([])}
                className="btn-secondary text-xs"
              >
                Limpar Tags
              </button>
            )}
          </div>
        </div>

        {selectedTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {selectedTags.map((tag, index) => (
              <span key={`${tag}-${index}`} className="badge badge-accent gap-1 pr-1">
                {tag}
                <button
                  type="button"
                  onClick={() => setSelectedTags((prev) => prev.filter((_, i) => i !== index))}
                  className="p-0.5 text-indigo-300 hover:text-white rounded"
                  aria-label={`Remover tag ${tag}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Estatísticas rápidas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="elevated">
          <p className="label">Total de Documentos</p>
          <p className="kpi-value mt-1 tabular-nums">{documents.length}</p>
        </div>
        <div className="elevated">
          <p className="label">Armazenamento Usado</p>
          <p className="kpi-value mt-1 tabular-nums">
            {formatFileSize(documents.reduce((sum, doc) => sum + doc.file_size, 0))}
          </p>
        </div>
        <div className="elevated">
          <p className="label">Documentos Este Mês</p>
          <p className="kpi-value mt-1 tabular-nums">{currentMonthCount}</p>
        </div>
        <div className="elevated">
          <p className="label">Tipos de Arquivo</p>
          <p className="kpi-value mt-1 tabular-nums">
            {[...new Set(documents.map((doc) => doc.file_type.split('/')[0]))].length}
          </p>
        </div>
      </div>

      {/* Visualização de Documentos */}
      <div className="elevated overflow-hidden">
        {viewMode === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 p-4">
            {documents.length === 0 ? (
              <div className="col-span-full text-center py-8">
                <p className="text-zinc-500">Nenhum documento encontrado</p>
                {hasActiveFilters && (
                  <p className="text-xs text-zinc-400 mt-2">Tente ajustar seus filtros de busca</p>
                )}
              </div>
            ) : (
              documents.map((doc) => {
                const tags = doc.tags || [];
                const isImage = IMAGE_MIME_TYPES.includes(doc.file_type);
                const thumbUrl = thumbnailUrls[doc.storage_path];
                const Icon = getFileIcon(doc.file_type, doc.file_name);

                return (
                  <div
                    key={doc.id}
                    className="group hover:border-zinc-700 transition-colors rounded-lg border border-zinc-800/60 bg-zinc-900/40 flex flex-col"
                  >
                    <div className="p-4 flex flex-col flex-1">
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-medium text-zinc-100 truncate">{doc.file_name}</h3>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            {formatFileSize(doc.file_size)} • {formatUploadDate(doc.uploaded_at)}
                          </p>
                          {doc.folder_path && (
                            <p className="text-xs text-zinc-400 mt-0.5 truncate">
                              <Folder className="w-3 h-3 inline-block mr-1" />
                              {doc.folder_path}
                            </p>
                          )}
                          {tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {tags.map((tag, tagIndex) => (
                                <span key={`${tag}-${tagIndex}`} className="badge badge-neutral px-2 py-0.5 text-[11px]">
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5 flex-shrink-0">
                          <button
                            onClick={() => openPreviewModal(doc)}
                            className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                            aria-label="Visualizar"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => openEditModal(doc)}
                            className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                            aria-label="Editar"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setConfirmDelete({ id: doc.id, name: doc.file_name })}
                            className="p-1 text-zinc-500 hover:text-rose-400 rounded hover:bg-zinc-800"
                            aria-label="Excluir"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-auto">
                        {isImage && thumbUrl ? (
                          <button
                            type="button"
                            onClick={() => openPreviewModal(doc)}
                            className="block w-full h-32 rounded-lg overflow-hidden border border-zinc-800/50 bg-zinc-950/60"
                          >
                            <img
                              src={thumbUrl}
                              alt={doc.file_name}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openPreviewModal(doc)}
                            className="flex items-center justify-center w-full h-32 rounded-lg border border-zinc-800/50 bg-zinc-900/50 hover:bg-zinc-800/40 transition-colors"
                          >
                            <Icon className="w-8 h-8 text-zinc-400" />
                          </button>
                        )}
                      </div>

                      <div className="mt-3 pt-3 border-t border-zinc-800/40 flex gap-2">
                        <button
                          onClick={() => handleOpenInNewTab(doc)}
                          className="btn-secondary text-xs py-2 px-3 flex-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Abrir
                        </button>
                        <button
                          onClick={() => handleDownload(doc)}
                          className="btn-primary text-xs py-2 px-3 flex-1"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/50 sticky top-0">
                  <th className="table-header">Nome do Arquivo</th>
                  <th className="table-header hidden md:table-cell">Tipo</th>
                  <th className="table-header hidden lg:table-cell text-right">Tamanho</th>
                  <th className="table-header hidden xl:table-cell">Pasta</th>
                  <th className="table-header text-center">Tags</th>
                  <th className="table-header hidden xl:table-cell text-center">Data Upload</th>
                  <th className="table-header w-32">Ações</th>
                </tr>
              </thead>
              <tbody>
                {documents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-zinc-500">
                      Nenhum documento encontrado
                    </td>
                  </tr>
                ) : (
                  documents.map((doc) => {
                    const tags = doc.tags || [];
                    return (
                      <tr key={doc.id} className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                        <td className="table-cell font-medium text-zinc-100 truncate max-w-[240px]">
                          {doc.file_name}
                        </td>
                        <td className="table-cell hidden md:table-cell text-zinc-400 text-xs">
                          {doc.file_type.split('/')[0].toUpperCase()}
                        </td>
                        <td className="table-cell hidden lg:table-cell text-right tabular-nums text-zinc-400">
                          {formatFileSize(doc.file_size)}
                        </td>
                        <td className="table-cell hidden xl:table-cell text-zinc-400">
                          {doc.folder_path || '-'}
                        </td>
                        <td className="table-cell text-center">
                          {tags.length > 0 ? (
                            <div className="flex flex-wrap gap-1 justify-center">
                              {tags.map((tag, tagIndex) => (
                                <span
                                  key={`${tag}-${tagIndex}`}
                                  className="badge badge-neutral px-1.5 py-0.5 text-[10px]"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-zinc-500">-</span>
                          )}
                        </td>
                        <td className="table-cell hidden xl:table-cell text-center tabular-nums text-zinc-400">
                          {formatUploadDate(doc.uploaded_at)}
                        </td>
                        <td className="table-cell">
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => openPreviewModal(doc)}
                              className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                              aria-label="Visualizar"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDownload(doc)}
                              className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                              aria-label="Download"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openEditModal(doc)}
                              className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                              aria-label="Editar"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setConfirmDelete({ id: doc.id, name: doc.file_name })}
                              className="p-1 text-zinc-500 hover:text-rose-400 rounded hover:bg-zinc-800"
                              aria-label="Excluir"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upload Modal */}
      <Modal
        isOpen={uploadModal}
        onClose={() => {
          if (!uploadProgress.uploading) resetUploadModal();
        }}
        title="Upload de Novo Documento"
        size="lg"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="space-y-2">
            <label className="block cursor-pointer">
              <input
                type="file"
                multiple
                onChange={(e) => setSelectedFiles(e.target.files)}
                className="hidden"
                disabled={uploadProgress.uploading}
              />
              <div className="flex items-center justify-center gap-2 p-6 w-full border border-dashed border-zinc-700 rounded-lg bg-zinc-950/40 hover:border-indigo-500/60 hover:bg-zinc-900/60 transition-colors text-sm text-zinc-300">
                <Plus className="w-4 h-4 text-indigo-400" />
                <span>Clique aqui para selecionar os arquivos</span>
              </div>
            </label>
            {selectedFiles && selectedFiles.length > 0 && (
              <div>
                <p className="text-xs text-zinc-500">
                  {selectedFiles.length} arquivo(s) selecionado(s)
                </p>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {Array.from(selectedFiles).map((file, index) => (
                    <span key={`${file.name}-${index}`} className="badge badge-neutral px-2 py-0.5 text-xs">
                      {file.name} ({formatFileSize(file.size)})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Tags (separadas por vírgula)"
              placeholder="ex: trabalho, projeto X, pessoal"
              value={uploadTagsInput}
              onChange={(e) => setUploadTagsInput(e.target.value)}
              disabled={uploadProgress.uploading}
            />
            <Input
              label="Pasta (opcional)"
              placeholder="ex: documentos/trabalho/2026"
              value={uploadFolderInput}
              onChange={(e) => setUploadFolderInput(e.target.value)}
              disabled={uploadProgress.uploading}
            />
          </div>

          {uploadProgress.uploading && (
            <div className="mt-2">
              <p className="text-xs text-zinc-500 mb-2">Progresso do upload:</p>
              <div className="w-full bg-zinc-800 rounded-full h-2.5 overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress.progress}%` }}
                />
              </div>
              <p className="text-xs text-zinc-400 mt-1 text-center tabular-nums">
                {uploadProgress.progress}% completo
              </p>
            </div>
          )}

          <p className="text-xs text-zinc-500">
            Limite de 50MB por arquivo. Formatos suportados: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX,
            JPG, PNG, GIF, WEBP, TXT, ZIP, RAR e outros.
          </p>

          <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
            <button
              type="button"
              onClick={resetUploadModal}
              disabled={uploadProgress.uploading}
              className="btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={uploadProgress.uploading || !selectedFiles || selectedFiles.length === 0}
              className="btn-primary"
            >
              {uploadProgress.uploading ? 'Enviando...' : 'Fazer Upload'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={!!editModal}
        onClose={() => setEditModal(null)}
        title={editModal ? `Editar: ${editModal.file_name}` : ''}
        size="lg"
      >
        {editModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await handleUpdate(editModal.id, {
                tags: parseTagsInput(editTagsInput),
                folder_path: editFolderInput.trim() || null,
              });
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Input label="Nome do Arquivo" value={editModal.file_name} readOnly />
              </div>
              <Input
                label="Tags (separadas por vírgula)"
                placeholder="ex: trabalho, projeto X, pessoal"
                value={editTagsInput}
                onChange={(e) => setEditTagsInput(e.target.value)}
              />
              <Input
                label="Pasta"
                placeholder="ex: documentos/trabalho/2026"
                value={editFolderInput}
                onChange={(e) => setEditFolderInput(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
              <button type="button" onClick={() => setEditModal(null)} className="btn-secondary">
                Cancelar
              </button>
              <button type="submit" className="btn-primary">
                Salvar Alterações
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Preview Modal */}
      <Modal
        isOpen={!!previewModal}
        onClose={closePreviewModal}
        title={previewModal ? `Visualizando: ${previewModal.file_name}` : ''}
        size="xl"
      >
        {previewModal && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-100 truncate">
                {previewModal.file_name}
              </h2>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-xs text-zinc-500">
                  {formatFileSize(previewModal.file_size)}
                </span>
                <span className="text-zinc-600">•</span>
                <span className="text-xs text-zinc-500">
                  {formatUploadDate(previewModal.uploaded_at)}
                </span>
              </div>
            </div>

            <div>
              {previewLoading ? (
                <div className="flex items-center justify-center h-64 rounded-lg border border-zinc-800/60 bg-zinc-950/40 text-xs text-zinc-400">
                  Carregando pré-visualização...
                </div>
              ) : previewError ? (
                <div className="p-8 text-center rounded-lg border border-rose-500/20 bg-rose-500/5 text-xs text-rose-300">
                  {previewError}
                </div>
              ) : previewModal.file_type === 'application/pdf' && previewUrl ? (
                <div className="w-full h-[60vh] rounded-lg border border-zinc-800/60 overflow-hidden bg-zinc-950">
                  <iframe
                    src={previewUrl}
                    title={`Preview de ${previewModal.file_name}`}
                    className="w-full h-full border-0"
                  />
                </div>
              ) : IMAGE_MIME_TYPES.includes(previewModal.file_type) && previewUrl ? (
                <div className="w-full max-h-[60vh] rounded-lg border border-zinc-800/60 bg-zinc-950 flex items-center justify-center overflow-hidden p-2">
                  <img
                    src={previewUrl}
                    alt={previewModal.file_name}
                    className="max-w-full max-h-[56vh] object-contain"
                  />
                </div>
              ) : previewModal.file_type === 'text/plain' ? (
                <div className="p-6 bg-zinc-950/60 rounded-lg border border-zinc-800/60 text-center text-sm text-zinc-400">
                  Use os botões abaixo para abrir ou baixar o arquivo de texto.
                </div>
              ) : (
                <div className="p-8 text-center bg-zinc-950/60 rounded-lg border border-zinc-800/60">
                  {(() => {
                    const Icon = getFileIcon(previewModal.file_type, previewModal.file_name);
                    return <Icon className="w-12 h-12 mb-4 mx-auto text-zinc-400" />;
                  })()}
                  <p className="text-zinc-400 text-sm">
                    Pré-visualização não disponível para este tipo de arquivo
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    Use o botão de download para abrir o arquivo em sua aplicação padrão
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
              <button onClick={() => handleOpenInNewTab(previewModal)} className="btn-secondary">
                <Eye className="w-3.5 h-3.5" /> Abrir em Nova Aba
              </button>
              <button onClick={() => handleDownload(previewModal)} className="btn-primary">
                <Download className="w-3.5 h-3.5" /> Download
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Confirmar Exclusão"
        size="sm"
      >
        {confirmDelete && (
          <div className="space-y-4">
            <p className="text-zinc-300">
              Tem certeza que deseja excluir{' '}
              <strong className="text-zinc-100">{confirmDelete.name}</strong>?
            </p>
            <p className="text-xs text-zinc-500">Esta ação não pode ser desfeita.</p>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setConfirmDelete(null)} className="btn-secondary">
                Cancelar
              </button>
              <button
                onClick={() => {
                  const targetId = confirmDelete.id;
                  setConfirmDelete(null);
                  handleDelete(targetId);
                }}
                className="btn-primary bg-rose-500 text-white hover:bg-rose-600"
              >
                Excluir
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
