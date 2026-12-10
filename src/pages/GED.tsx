import { useEffect, useState, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  Plus, Trash2, Edit, X,
  CheckCircle2, Paperclip, Download, Search, Folder,
  Image, FileText, FilePlus, ChevronRight, Eye
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

// Tipos de arquivo e seus ícones
const FILE_ICONS: Record<string, React.ComponentType<any>> = {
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
  txt: FileText,
  zip: FilePlus,
  rar: FilePlus,
  default: Paperclip
};

function getFileIcon(fileType: string) {
  const ext = fileType.split('/').pop() || '';
  return FILE_ICONS[ext as keyof typeof FILE_ICONS] || FILE_ICONS.default;
}

function Badge({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const baseClasses = 'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border';
  const statusColors: Record<string, string> = {
    documento: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    apresentacao: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    planilha: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    imagem: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    texto: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
    compactacao: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    outro: 'bg-zinc-800/50 text-zinc-400 border-zinc-700/50',
  };

  const key = typeof children === 'string' ? children.toLowerCase().replace(' ', '_') : 'outro';
  return (
    <span className={`${baseClasses} ${statusColors[key] || 'bg-zinc-800/50 text-zinc-400 border-zinc-700/50'} ${className}`}>
      {children}
    </span>
  );
}

function Modal({ isOpen, onClose, title, children, size = 'md' }: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  if (!isOpen) return null;

  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80">
      <div className={`${sizes[size]} w-full surface-2 border border-zinc-800 rounded-lg shadow-[0_4px_12px_rgba(0,0,0,0.4)] overflow-hidden`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
          <button onClick={onClose} className="p-1 text-zinc-500 hover:text-zinc-300 rounded-md hover:bg-zinc-800">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 max-h-[70vh] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

function Input({ label, error, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <div className="space-y-1.5">
      <label className="label">{label}</label>
      <input className={`input ${error ? 'border-rose-500/50 focus:ring-rose-500' : ''}`} {...props} />
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

function Textarea({ label, error, className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  return (
    <div className="space-y-1.5">
      <label className="label">{label}</label>
      <textarea className={`input ${error ? 'border-rose-500/50 focus:ring-rose-500' : ''} ${className || ''}`} {...props} />
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

interface SelectProps<T extends string = string> {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onValueChange: (value: T) => void;
  error?: string;
}

function Select<T extends string = string>({ label, options, value, onValueChange, error, ...props }: SelectProps<T> & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'>) {
  return (
    <div className="space-y-1.5">
      <label className="label">{label}</label>
      <select
        value={value}
        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onValueChange(e.target.value as T)}
        className={`input ${error ? 'border-rose-500/50 focus:ring-rose-500' : ''}`}
        {...props}
      >
        {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
      </select>
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}

// Função para formatar tamanho de arquivo
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

interface GedDocument {
  id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  storage_path: string;
  tags: string[];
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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [filterFolder, setFilterFolder] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [uploadModal, setUploadModal] = useState(false);
  const [editModal, setEditModal] = useState<GedDocument | null>(null);
  const [previewModal, setPreviewModal] = useState<GedDocument | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ progress: number; uploading: boolean }>({ progress: 0, uploading: false });

  // Estados para upload
  const [selectedFiles, setSelectedFiles] = useState<FileList | null>(null);
  const [tagsInput, setTagsInput] = useState('');
  const [folderInput, setFolderInput] = useState('');

  useEffect(() => {
    if (!user) return;
    loadDocuments();
  }, [user, searchQuery, selectedTags, filterFolder]);

  const loadDocuments = async () => {
    if (!user) return;
    setLoading(true);
    try {
      let query = supabase
        .from('ged_documents')
        .select('*')
        .eq('user_id', user.id)
        .order('uploaded_at', { ascending: false });

      // Aplicar filtros de busca
      if (searchQuery.trim()) {
        query = query.ilike('file_name', `%${searchQuery.trim()}%`);
      }

      // Filtrar por tags (se houver tags selecionadas)
      if (selectedTags.length > 0) {
        // Nota: Isso seria mais eficiente com uma função SQL personalizada
        // Por enquanto, filtramos client-side após buscar todos
        query = query.contains('tags', selectedTags);
      }

      // Filtrar por pasta
      if (filterFolder) {
        query = query.eq('folder_path', filterFolder);
      }

      const { data, error } = await query;

      if (error) throw error;

      // Filtrar por tags client-side (porque o contains do PostgREST pode não funcionar como esperado com arrays)
      const filteredByTags = selectedTags.length > 0
        ? data.filter(doc =>
            selectedTags.every(tag =>
              (doc.tags || []).includes(tag)
            )
          )
        : data;

      setDocuments(filteredByTags);
    } catch (error) {
      console.error('Error loading documents:', error);
    } finally {
      setLoading(false);
    }
  };

  // Função para fazer upload de arquivos
  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFiles || selectedFiles.length === 0) return;

    setUploadProgress({ progress: 0, uploading: true });

    try {
      const uploadPromises = Array.from(selectedFiles).map(async (file) => {
        // Validar tamanho do arquivo (50MB limite)
        if (file.size > 50 * 1024 * 1024) {
          throw new Error(`Arquivo ${file.name} excede o limite de 50MB`);
        }

        const fileExt = file.name.split('.').pop()?.toLowerCase() || '';
        const fileType = file.type || `application/${fileExt}`;
        const fileName = file.name;
        const tags = tagsInput
          .split(',')
          .map(tag => tag.trim())
          .filter(tag => tag.length > 0);
        const folderPath = folderInput.trim() || null;

        const filePath = `${user.id}/${Date.now()}-${fileName.replace(/\s+/g, '_')}`;

        // Upload para Supabase Storage
        const { data: uploadData, error: uploadError } = await supabase
          .storage
          .from('ged-documents')
          .upload(filePath, file);

        if (uploadError) throw uploadError;

        // Inserir metadata na tabela
        const { data: dbData, error: dbError } = await supabase
          .from('ged_documents')
          .insert({
            user_id: user.id,
            file_name: fileName,
            file_type: fileType,
            file_size: file.size,
            storage_path: uploadData.path,
            tags: tags,
            folder_path: folderPath,
            uploaded_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });

        if (dbError) throw dbError;

        return dbData;
      });

      const results = await Promise.all(uploadPromises);

      // Resetar formulário
      setSelectedFiles(null);
      setTagsInput('');
      setFolderInput('');
      setUploadModal(false);

      // Recarregar documentos
      await loadDocuments();
    } catch (error: any) {
      console.error('Upload error:', error);
      alert(`Erro no upload: ${error.message}`);
    } finally {
      setUploadProgress({ progress: 0, uploading: false });
    }
  };

  // Função para excluir documento
  const handleDelete = async (id: string) => {
    try {
      // Primeiro buscar o documento para obter o storage_path
      const { data: documentData, error: fetchError } = await supabase
        .from('ged_documents')
        .select('storage_path')
        .eq('id', id)
        .single();

      if (fetchError) throw fetchError;

      // Excluir do storage
      const { error: storageError } = await supabase
        .storage
        .from('ged-documents')
        .remove([documentData.storage_path]);

      if (storageError) throw storageError;

      // Excluir do banco de dados
      const { error: dbError } = await supabase
        .from('ged_documents')
        .delete()
        .eq('id', id);

      if (dbError) throw dbError;

      // Recarregar lista
      await loadDocuments();
    } catch (error: any) {
      console.error('Delete error:', error);
      alert(`Erro ao excluir: ${error.message}`);
    }
  };

  // Função para atualizar documento (tags, pasta, etc.)
  const handleUpdate = async (id: string, updates: Partial<GedDocument>) => {
    try {
      const { error } = await supabase
        .from('ged_documents')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      if (error) throw error;

      setEditModal(null);
      await loadDocuments();
    } catch (error: any) {
      console.error('Update error:', error);
      alert(`Erro ao atualizar: ${error.message}`);
    }
  };

  // Função para gerar URL pública temporária (válida por 1 hora)
  const getPublicUrl = async (storagePath: string): Promise<string> => {
    const { data } = await supabase
      .storage
      .from('ged-documents')
      .createSignedUrl(storagePath, 3600); // 1 hora em segundos

    if (data?.signedUrl) {
      return data.signedUrl;
    }
    throw new Error('Não foi possível gerar URL pública');
  };

  // Filtrar pastas únicas para o filtro
  const uniqueFolders = useMemo(() => {
    return [...new Set(documents.map(doc => doc.folder_path).filter(Boolean))];
  }, [documents]);

  // Documentos filtrados (já filtrados pelo loadDocuments, mas mantemos por segurança)
  const filteredDocuments = documents;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <svg className="w-8 h-8 text-zinc-500 animate-spin" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" strokeDasharray="62.83" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">GED - Gerenciamento de Documentos</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Armazene, organize e encontre seus documentos importantes</p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            label="Visualização"
            options={[
              { value: 'grid', label: 'Grid' },
              { value: 'list', label: 'Lista' }
            ]}
            value={viewMode}
            onValueChange={(v: string) => setViewMode(v as 'grid' | 'list')}
            className="w-36"
          />
          <button onClick={() => setUploadModal(true)} className="btn-primary gap-2">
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
            onChange={e => setSearchQuery(e.target.value)}
            className="input w-48"
          />
          <Select<string>
            label="Pasta"
            options={[{ value: '', label: 'Todas' }, ...uniqueFolders.map(folder => ({ value: folder, label: folder }))]}
            value={filterFolder || ''}
            onValueChange={(v: string) => setFilterFolder(v === '' ? null : v)}
          />
          <div className="flex items-center gap-2">
            <Input
              label="Tags"
              placeholder="ex: trabalho, pessoal, projeto"
              value={tagsInput}
              onChange={e => setTagsInput(e.target.value)}
              className="input w-48"
            />
            {selectedTags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {selectedTags.map((tag, index) => (
                  <span key={index} className="badge-accent px-2 py-0.5 text-xs">
                    {tag}
                    <button
                      onClick={() => {
                        const newTags = [...selectedTags];
                        newTags.splice(index, 1);
                        setSelectedTags(newTags);
                      }}
                      className="p-1 text-zinc-500 hover:text-zinc-300"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const newTags = tagsInput
                  .split(',')
                  .map(tag => tag.trim())
                  .filter(tag => tag.length > 0);
                setSelectedTags(newTags);
                setTagsInput('');
              }}
              className="btn-secondary text-xs"
            >
              Aplicar Tags
            </button>
            <button
              onClick={() => setSelectedTags([])}
              className="btn-secondary text-xs"
            >
              Limpar Tags
            </button>
          </div>
        </div>
      </div>

      {/* Estatísticas rápidas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="elevated">
          <p className="label">Total de Documentos</p>
          <p className="kpi-value mt-1 tabular-nums">{filteredDocuments.length}</p>
        </div>
        <div className="elevated">
          <p className="label">Armazenamento Usado</p>
          <p className="kpi-value mt-1 tabular-nums">
            {formatFileSize(filteredDocuments.reduce((sum, doc) => sum + doc.file_size, 0))}
          </p>
        </div>
        <div className="elevated">
          <p className="label">Documentos Este Mês</p>
          <p className="kpi-value mt-1 tabular-nums">
            {filteredDocuments.filter(doc => {
              const uploadDate = new Date(doc.uploaded_at);
              const now = new Date();
              return uploadDate.getMonth() === now.getMonth() &&
                     uploadDate.getFullYear() === now.getFullYear();
            }).length}
          </p>
        </div>
        <div className="elevated">
          <p className="label">Tipos de Arquivo</p>
          <p className="kpi-value mt-1 tabular-nums">
            {[...new Set(filteredDocuments.map(doc => doc.file_type.split('/')[0]))].length}
          </p>
        </div>
      </div>

      {/* Visualização de Documentos */}
      <div className="elevated overflow-hidden">
        {viewMode === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 p-4">
            {filteredDocuments.length === 0 ? (
              <div className="col-span-full text-center py-8">
                <p className="text-zinc-500">Nenhum documento encontrado</p>
                {searchQuery.length > 0 || selectedTags.length > 0 || filterFolder && (
                  <p className="text-xs text-zinc-400 mt-2">Tente ajustar seus filtros de busca</p>
                )}
              </div>
            ) : (
              filteredDocuments.map((doc, index) => (
                <div key={doc.id} className="group hover:border-surface-800 transition-colors rounded-lg border border-zinc-800/30">
                  <div className="p-4">
                    {/* Cabeçalho com nome e ações */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-zinc-100 truncate max-w-[200px]">{doc.file_name}</h3>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {formatFileSize(doc.file_size)} • {format(parseISO(doc.uploaded_at), 'dd/MM/yyyy', { locale: ptBR })}
                        </p>
                        {doc.folder_path && (
                          <p className="text-xs text-zinc-400 mt-0.5">
                            <Folder className="w-3 h-3 inline-block mr-1" /> {doc.folder_path}
                          </p>
                        )}
                        {doc.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {doc.tags.map((tag, tagIndex) => (
                              <span key={tagIndex} className="badge-neutral px-2 py-0.5 text-xs">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setPreviewModal(doc)}
                          className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                          aria-label="Visualizar"
                        >
                          <Search className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => setEditModal(doc)}
                          className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                          aria-label="Editar"
                        >
                          <Edit className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => {
                            setConfirmDelete({ id: doc.id, name: doc.file_name });
                          }}
                          className="p-1 text-zinc-500 hover:text-rose-400 rounded hover:bg-zinc-800"
                          aria-label="Excluir"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Preview ou ícone do arquivo */}
                    <div className="mt-4">
                      {['image/jpeg', 'image/png', 'image/gif'].includes(doc.file_type) && (
                        <div className="aspect-w-4 aspect-h-3 w-full rounded-lg overflow-hidden border border-zinc-800/50">
                          <img
                            src={`https://${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/ged-documents/${doc.storage_path}`}
                            alt={doc.file_name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = '/broken-image.png'; // Imagem de fallback
                            }}
                          />
                        </div>
                      )}
                      {!['image/jpeg', 'image/png', 'image/gif'].includes(doc.file_type) && (
                        <div className="flex items-center justify-center h-24 rounded-lg border border-zinc-800/50 bg-zinc-900/50">
                          {(function() { const Icon = getFileIcon(doc.file_type); return <Icon className="w-8 h-8 text-zinc-400" />; })()}
                        </div>
                      )}
                    </div>

                    {/* Ações rápidas */}
                    <div className="mt-3 pt-3 border-t border-zinc-800/30">
                      <div className="flex gap-2">
                        <button
                          onClick={async () => {
                            try {
                              const url = await getPublicUrl(doc.storage_path);
                              window.open(url, '_blank');
                            } catch (error) {
                              alert('Erro ao gerar link de visualização');
                            }
                          }}
                          className="btn-secondary text-xs flex-1"
                        >
                          <Eye className="w-3 h-3 mr-1" /> Visualizar
                        </button>
                        <button
                          onClick={async () => {
                            try {
                              const { data } = await supabase
                                .storage
                                .from('ged-documents')
                                .createSignedUrl(doc.storage_path, 3600);

                              if (data?.signedUrl) {
                                window.location.href = data.signedUrl;
                              } else {
                                throw new Error('URL não gerada');
                              }
                            } catch (error) {
                              alert('Erro ao gerar link de download');
                            }
                          }}
                          className="btn-primary text-xs flex-1"
                        >
                          <Download className="w-3 h-3 mr-1" /> Download
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/50 sticky top-0">
                  <th className="table-header w-8"></th>
                  <th className="table-header">Nome do Arquivo</th>
                  <th className="table-header hidden md:table-cell">Tipo</th>
                  <th className="table-header hidden lg:table-cell">Tamanho</th>
                  <th className="table-header hidden xl:table-cell">Pasta</th>
                  <th className="table-header text-center w-20">Tags</th>
                  <th className="table-header hidden xl:table-cell">Data Upload</th>
                  <th className="table-header w-32">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocuments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-zinc-500">Nenhum documento encontrado</td>
                  </tr>
                ) : (
                  filteredDocuments.map((doc) => (
                    <tr key={doc.id} className="border-t border-zinc-800/50 hover:bg-zinc-800/30">
                      <td className="table-cell">
                        <input
                          type="checkbox"
                          className="w-4 h-4 rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 bg-zinc-900"
                        />
                      </td>
                      <td className="table-cell font-medium text-zinc-100 truncate max-w-[200px]">{doc.file_name}</td>
                      <td className="table-cell hidden md:table-cell text-zinc-400 text-sm">{doc.file_type.split('/')[0].toUpperCase()}</td>
                      <td className="table-cell hidden lg:table-cell text-right tabular-nums text-zinc-400">{formatFileSize(doc.file_size)}</td>
                      <td className="table-cell hidden xl:table-cell text-zinc-400">{doc.folder_path || '-'}</td>
                      <td className="table-cell text-center">
                        {doc.tags.length > 0 ? (
                          <div className="flex flex-wrap gap-1 justify-center">
                            {doc.tags.map((tag, tagIndex) => (
                              <span key={tagIndex} className="badge-neutral px-1.5 py-0.5 text-[10px]">
                                {tag}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-zinc-500">-</span>
                        )}
                      </td>
                      <td className="table-cell hidden xl:table-cell text-center tabular-nums text-zinc-400">
                        {format(parseISO(doc.uploaded_at), 'dd/MM/yyyy', { locale: ptBR })}
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setPreviewModal(doc)}
                            className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                            aria-label="Visualizar"
                          >
                            <Search className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setEditModal(doc)}
                            className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                            aria-label="Editar"
                          >
                            <Edit className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => {
                              setConfirmDelete({ id: doc.id, name: doc.file_name });
                            }}
                            className="p-1 text-zinc-500 hover:text-rose-400 rounded hover:bg-zinc-800"
                            aria-label="Excluir"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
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
          setUploadModal(false);
          setSelectedFiles(null);
          setTagsInput('');
          setFolderInput('');
        }}
        title="Upload de Novo Documento"
        size="lg"
      >
        {uploadModal && (
          <form onSubmit={handleUpload} className="space-y-4">
            <div className="flex gap-2 flex-wrap">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="file"
                  multiple
                  onChange={e => setSelectedFiles(e.target.files)}
                  className="hidden"
                />
                <div className="flex items-center gap-2 p-4 w-full border border-zinc-800/30 rounded-lg hover:border-zinc-700/30 transition-colors">
                  <Plus className="w-4 h-4" />
                  <span>Clique aqui ou arraste os arquivos para upload</span>
                </div>
              </label>
              {selectedFiles && selectedFiles.length > 0 && (
                <div className="flex-1 min-w-[200px]">
                  <p className="text-xs text-zinc-500 mt-2">
                    {selectedFiles.length} arquivo(s) selecionado(s)
                  </p>
                  <div class="flex flex-wrap gap-1 mt-1">
                    {Array.from(selectedFiles).map((file, index) => (
                      <span key={index} className="badge-neutral px-2 py-0.5 text-xs">
                        {file.name} ({formatFileSize(file.size)})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Tags (separadas por vírgula)"
                placeholder="ex: trabalho, projeto X, pessoal"
                value={tagsInput}
                onChange={e => setTagsInput(e.target.value)}
              />
              <Input
                label="Pasta (opcional)"
                placeholder="ex: documentos/trabalho/2024"
                value={folderInput}
                onChange={e => setFolderInput(e.target.value)}
              />
            </div>

            {uploadProgress.uploading && (
              <div className="mt-4">
                <p className="text-xs text-zinc-500 mb-2">Progresso do upload:</p>
                <div className="w-full bg-zinc-800/30 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-full bg-indigo-500 rounded-full transition-all duration-300`}
                    style={{ width: `${uploadProgress.progress}%` }}
                  ></div>
                </div>
                <p className="text-xs text-zinc-400 mt-1 text-center">
                  {uploadProgress.progress}% completo
                </p>
              </div>
            )}

            <p className="text-xs text-zinc-500">
              Limite de 50MB por arquivo. Formatos suportados: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG, PNG, GIF, TXT, ZIP, RAR e outros.
            </p>

            <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
              <button type="button" onClick={() => setUploadModal(false)} className="btn-secondary">
                Cancelar
              </button>
              <button type="submit" className="btn-primary {uploadProgress.uploading ? 'opacity-50 cursor-not-allowed' : ''}">
                {uploadProgress.uploading ? 'Uploading...' : 'Fazer Upload'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={!!editModal}
        onClose={() => setEditModal(null)}
        title={editModal ? `Editar: ${editModal.file_name}` : ''}
        size="lg"
      >
        {editModal && (
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!editModal) return;
            await handleUpdate(editModal.id, {
              tags: tagsInput
                .split(',')
                .map(tag => tag.trim())
                .filter(tag => tag.length > 0),
              folder_path: folderInput.trim() || null
            });
          }} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Nome do Arquivo"
                value={editModal.file_name}
                onChange={e => {/* Não permitir edição do nome diretamente - poderia quebrar links */}}
                readOnly
              />
              <Input
                label="Tags (separadas por vírgula)"
                placeholder="ex: trabalho, projeto X, pessoal"
                value={tagsInput}
                onChange={e => setTagsInput(e.target.value)}
              />
              <Input
                label="Pasta"
                placeholder="ex: documentos/trabalho/2024"
                value={folderInput}
                onChange={e => setFolderInput(e.target.value)}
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
        onClose={() => setPreviewModal(null)}
        title={previewModal ? `Visualizando: ${previewModal.file_name}` : ''}
        size="xl"
      >
        {previewModal && (
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-zinc-100">{previewModal.file_name}</h2>
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-500">{formatFileSize(previewModal.file_size)}</span>
                <span className="text-zinc-600">•</span>
                <span className="text-xs text-zinc-500">{format(parseISO(previewModal.uploaded_at), 'dd/MM/yyyy', { locale: ptBR })}</span>
              </div>
            </div>

            {/* Conteúdo do preview */}
            <div className="mb-6">
              {['application/pdf'].includes(previewModal.file_type) && (
                <div className="aspect-w-4 aspect-h-3 w-full rounded-lg border border-zinc-800/50 overflow-hidden">
                  <iframe
                    src={`https://${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/ged-documents/${previewModal.storage_path}`}
                    title="PDF Preview"
                    className="w-full h-full border-0"
                    allowFullScreen
                  >
                  </iframe>
                </div>
              )}
              {['image/jpeg', 'image/png', 'image/gif'].includes(previewModal.file_type) && (
                <div className="aspect-w-4 aspect-h-3 w-full rounded-lg border border-zinc-800/50">
                  <img
                    src={`https://${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/ged-documents/${previewModal.storage_path}`}
                    alt={previewModal.file_name}
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = '/broken-image.png';
                    }}
                  />
                </div>
              )}
              {['text/plain'].includes(previewModal.file_type) && (
                <div className="p-4 bg-zinc-900/50 rounded-lg border border-zinc-800/50 h-96 overflow-auto">
                  <pre className="text-zinc-400 text-sm whitespace-pre-wrap">
                    {/* Carregar o conteúdo do arquivo de texto */}
                    {/* Isso exigiria uma chamada adicional para buscar o conteúdo - por simplicidade, vamos indicar para download */}
                    Conteúdo de texto disponível para download
                  </pre>
                </div>
              )}
              {!['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'text/plain'].includes(previewModal.file_type) && (
                <div className="p-8 text-center bg-zinc-900/50 rounded-lg border border-zinc-800/50">
                  {(function() { const Icon = getFileIcon(previewModal.file_type); return <Icon className="w-12 h-12 mb-4 text-zinc-400" />; })()}
                  <p className="text-zinc-500">Pré-visualização não disponível para este tipo de arquivo</p>
                  <p className="text-xs text-zinc-400">Use o botão de download para abrir o arquivo em sua aplicação padrão</p>
                </div>
              )}
            </div>

            {/* Ações */}
            <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
              <button
                onClick={async () => {
                  try {
                    const url = await getPublicUrl(previewModal.storage_path);
                    window.open(url, '_blank');
                  } catch (error) {
                    alert('Erro ao gerar link de visualização');
                  }
                }}
                className="btn-secondary"
              >
                <Eye className="w-3 h-3 mr-1" /> Abrir em Nova Aba
              </button>
              <button
                onClick={async () => {
                  try {
                    const { data } = await supabase
                      .storage
                      .from('ged-documents')
                      .createSignedUrl(previewModal.storage_path, 3600);

                    if (data?.signedUrl) {
                      window.location.href = data.signedUrl;
                    } else {
                      throw new Error('URL não gerada');
                    }
                  } catch (error) {
                    alert('Erro ao gerar link de download');
                  }
                }}
                className="btn-primary"
              >
                <Download className="w-3 h-3 mr-1" /> Download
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
            <p className="text-zinc-300">Tem certeza que deseja excluir <strong className="text-zinc-100">{confirmDelete.name}</strong>?</p>
            <p className="text-xs text-zinc-500">Esta ação não pode ser desfeita.</p>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setConfirmDelete(null)} className="btn-secondary">Cancelar</button>
              <button
                onClick={() => {
                  handleDelete(confirmDelete.id);
                  setConfirmDelete(null);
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