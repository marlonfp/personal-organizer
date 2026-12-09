import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { SaasIdea, SaasProject, SaasTask } from '../types';
import {
  Plus, Trash2, Edit, ArrowRight, GitBranch, Globe,
  X,
  Star, Zap, Clock,
  List, Lightbulb, FolderKanban, CheckCircle2
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { DatePicker } from '../components/DatePicker';

const STATUS_OPTIONS: Array<{ value: SaasProject['status']; label: string }> = [
  { value: 'ideia', label: 'Ideia' },
  { value: 'mvp', label: 'MVP' },
  { value: 'em_desenvolvimento', label: 'Em Desenvolvimento' },
  { value: 'producao', label: 'Produção' },
  { value: 'pausado', label: 'Pausado' },
];

const TASK_CATEGORIES = ['feature', 'bug', 'infra', 'marketing'] as const;
const TASK_PRIORITIES = ['alta', 'media', 'baixa'] as const;

function Badge({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const baseClasses = 'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium';
  const statusColors: Record<string, string> = {
    ideia: 'bg-zinc-800/50 text-zinc-400 border-zinc-700/50',
    mvp: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    em_desenvolvimento: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    producao: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    pausado: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    nova: 'bg-zinc-800/50 text-zinc-400 border-zinc-700/50',
    validando: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    descartada: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    promovida: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    alta: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    media: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    baixa: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    feature: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    bug: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    infra: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
    marketing: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  };

  const key = typeof children === 'string' ? children.toLowerCase().replace(' ', '_') : '';
  return (
    <span className={`${baseClasses} border ${statusColors[key] || 'bg-zinc-800/50 text-zinc-400 border-zinc-700/50'} ${className}`}>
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

function Drawer({ isOpen, onClose, title, children, size = 'lg' }: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'md' | 'lg' | 'xl';
}) {
  if (!isOpen) return null;

  const sizes = {
    md: 'w-96',
    lg: 'w-[480px]',
    xl: 'w-[640px]',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end pointer-events-none">
      <div className="fixed inset-0 bg-zinc-950/80 pointer-events-auto" onClick={onClose} />
      <div className="fixed inset-y-0 right-0 pointer-events-auto z-50 flex flex-col overflow-hidden" style={{ width: sizes[size] }}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800 flex-shrink-0">
          <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
          <button onClick={onClose} className="p-1 text-zinc-500 hover:text-zinc-300 rounded-md hover:bg-zinc-800">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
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

export function SaasIdeas() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'projects' | 'tasks' | 'ideas'>('projects');
  const [loading, setLoading] = useState(true);

  // Data
  const [projects, setProjects] = useState<SaasProject[]>([]);
  const [tasks, setTasks] = useState<SaasTask[]>([]);
  const [ideas, setIdeas] = useState<SaasIdea[]>([]);

  // Modals/Drawers
  const [projectDrawer, setProjectDrawer] = useState<SaasProject | null>(null);
  const [projectTaskTable, setProjectTaskTable] = useState<SaasProject | null>(null);
  const [taskModal, setTaskModal] = useState<SaasTask | null>(null);
  const [ideaModal, setIdeaModal] = useState<SaasIdea | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ type: string; id: string; name: string } | null>(null);

  // Filters
  const [taskFilters, setTaskFilters] = useState({
    projectId: '',
    category: '',
    priority: '',
    isDone: '',
  });

  useEffect(() => {
    if (!user) return;
    loadAllData();
  }, [user]);

  const loadAllData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const userId = user.id;
      const [{ data: projectsData }, { data: tasksData }, { data: ideasData }] = await Promise.all([
        supabase.from('saas_projects').select('*').eq('user_id', userId).order('priority').order('created_at', { ascending: false }),
        supabase.from('saas_tasks').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        supabase.from('saas_ideas').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      ]);

      setProjects(projectsData || []);
      setTasks(tasksData || []);
      setIdeas(ideasData || []);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Project actions
  const handleCreateProject = async (data: Partial<SaasProject>) => {
    if ('_cancel' in data) { setProjectDrawer(null); return; }
    if (!user) return;
    const { error } = await supabase.from('saas_projects').insert({
      ...data,
      user_id: user.id,
      status: data.status || 'ideia',
      priority: data.priority || 2,
    } as any);
    if (!error) { loadAllData(); setProjectDrawer(null); }
  };

  const handleUpdateProject = async (id: string, data: Partial<SaasProject>) => {
    if ('_cancel' in data) { setProjectDrawer(null); return; }
    const { error } = await supabase.from('saas_projects').update(data).eq('id', id);
    if (!error) { loadAllData(); setProjectDrawer(null); }
  };

  const handleDeleteProject = async (id: string) => {
    await supabase.from('saas_projects').delete().eq('id', id);
    loadAllData();
    setConfirmDelete(null);
  };

  // Task actions
  const handleCreateTask = async (data: Partial<SaasTask>) => {
    if ('_cancel' in data) { setTaskModal(null); return; }
    if (!user) return;
    const { error } = await supabase.from('saas_tasks').insert({
      ...data,
      user_id: user.id,
      is_done: false,
    } as any);
    if (!error) { loadAllData(); setTaskModal(null); }
  };

  const handleUpdateTask = async (id: string, data: Partial<SaasTask>) => {
    if ('_cancel' in data) { setTaskModal(null); return; }
    const { error } = await supabase.from('saas_tasks').update(data).eq('id', id);
    if (!error) loadAllData();
  };

  const handleDeleteTask = async (id: string) => {
    await supabase.from('saas_tasks').delete().eq('id', id);
    loadAllData();
    setConfirmDelete(null);
  };

  // Task table handlers
  const handleUpdateTaskTable = async (id: string, data: Partial<SaasTask>) => {
    const { error } = await supabase.from('saas_tasks').update(data).eq('id', id);
    if (!error) loadAllData();
  };

  const handleDeleteTaskTable = async (id: string) => {
    await supabase.from('saas_tasks').delete().eq('id', id);
    loadAllData();
  };

  const handleCreateTaskTable = async (data: Partial<SaasTask>) => {
    if (!user) return;
    const { error } = await supabase.from('saas_tasks').insert({
      ...data,
      user_id: user.id,
      is_done: false,
    } as any);
    if (!error) loadAllData();
  };

  // Idea actions
  const handleCreateIdea = async (data: Partial<SaasIdea>) => {
    if (!user) return;
    const { error } = await supabase.from('saas_ideas').insert({
      ...data,
      user_id: user.id,
      status: 'nova',
    } as any);
    if (!error) { loadAllData(); setIdeaModal(null); }
  };

  const handleUpdateIdea = async (id: string, data: Partial<SaasIdea>) => {
    const { error } = await supabase.from('saas_ideas').update(data).eq('id', id);
    if (!error) { loadAllData(); setIdeaModal(null); }
  };

  const handlePromoteIdea = async (idea: SaasIdea) => {
    if (!user) return;
    const { data: project, error } = await supabase.from('saas_projects').insert({
      user_id: user.id,
      name: idea.title,
      description: idea.problem_statement,
      status: 'ideia',
      priority: 2,
    } as any).select().single();

    if (!error && project) {
      await supabase.from('saas_ideas').update({
        status: 'promovida',
        promoted_project_id: project.id
      }).eq('id', idea.id);
      loadAllData();
    }
  };

  const handleDeleteIdea = async (id: string) => {
    await supabase.from('saas_ideas').delete().eq('id', id);
    loadAllData();
    setConfirmDelete(null);
  };

  // Project progress calculation
  const getProjectProgress = (projectId: string) => {
    const projectTasks = tasks.filter(t => t.project_id === projectId);
    if (projectTasks.length === 0) return 0;
    const done = projectTasks.filter(t => t.is_done).length;
    return Math.round((done / projectTasks.length) * 100);
  };

  const getProjectTasks = (projectId: string) => tasks.filter(t => t.project_id === projectId);

  const filteredTasks = tasks.filter(t => {
    if (taskFilters.projectId && t.project_id !== taskFilters.projectId) return false;
    if (taskFilters.category && t.category !== taskFilters.category) return false;
    if (taskFilters.priority && t.priority !== taskFilters.priority) return false;
    if (taskFilters.isDone !== '' && t.is_done !== (taskFilters.isDone === 'true')) return false;
    return true;
  });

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
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">SaaS & Ideias</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Gerencie projetos, tarefas e banco de ideias</p>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex gap-1 bg-zinc-900/60 border border-zinc-800 rounded-md p-1">
        <button
          onClick={() => setActiveTab('projects')}
          className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === 'projects'
              ? 'surface-2/80 text-zinc-50 border-l-2 border-indigo-400'
              : 'text-zinc-400 hover:text-zinc-50 hover:bg-zinc-800/60'
          }`}
        >
          <FolderKanban className="w-4 h-4" strokeWidth={1.75} />
          Projetos Ativos
        </button>
        <button
          onClick={() => setActiveTab('tasks')}
          className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === 'tasks'
              ? 'surface-2/80 text-zinc-50 border-l-2 border-indigo-400'
              : 'text-zinc-400 hover:text-zinc-50 hover:bg-zinc-800/60'
          }`}
        >
          <List className="w-4 h-4" strokeWidth={1.75} />
          To-Dos (Foco Geral)
        </button>
        <button
          onClick={() => setActiveTab('ideas')}
          className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === 'ideas'
              ? 'surface-2/80 text-zinc-50 border-l-2 border-indigo-400'
              : 'text-zinc-400 hover:text-zinc-50 hover:bg-zinc-800/60'
          }`}
        >
          <Lightbulb className="w-4 h-4" strokeWidth={1.75} />
          Banco de Ideias
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'projects' && (
        <ProjectKanban
          projects={projects}
          getProjectProgress={getProjectProgress}
          getProjectTasks={getProjectTasks}
          onOpenDrawer={setProjectDrawer}
          onOpenTaskTable={setProjectTaskTable}
        />
      )}

      {activeTab === 'tasks' && (
        <TasksView
          tasks={filteredTasks}
          projects={projects}
          filters={taskFilters}
          setFilters={setTaskFilters}
          onCreate={handleCreateTask}
          onUpdate={handleUpdateTask}
          onDelete={setConfirmDelete}
          onOpenModal={setTaskModal}
        />
      )}

      {activeTab === 'ideas' && (
        <IdeasView
          ideas={ideas}
          onPromote={handlePromoteIdea}
          onDelete={setConfirmDelete}
          onOpenModal={setIdeaModal}
        />
      )}

      {/* Project Drawer */}
      <Drawer
        isOpen={!!projectDrawer}
        onClose={() => setProjectDrawer(null)}
        title={projectDrawer ? (projectDrawer.id ? 'Editar Projeto' : 'Novo Projeto') : ''}
        size="lg"
      >
        {projectDrawer && <ProjectForm project={projectDrawer} onSubmit={(data: Partial<SaasProject>) => projectDrawer.id ? handleUpdateProject(projectDrawer.id, data) : handleCreateProject(data)} />}
      </Drawer>

      {/* Task Modal */}
      <Modal
        isOpen={!!taskModal}
        onClose={() => setTaskModal(null)}
        title={taskModal ? (taskModal.id ? 'Editar Tarefa' : 'Nova Tarefa') : ''}
        size="md"
      >
        {taskModal && <TaskForm task={taskModal} projects={projects} onSubmit={(data: Partial<SaasTask>) => taskModal.id ? handleUpdateTask(taskModal.id, data) : handleCreateTask(data)} />}
      </Modal>

      {/* Idea Modal */}
      <Modal
        isOpen={!!ideaModal}
        onClose={() => setIdeaModal(null)}
        title={ideaModal ? (ideaModal.id ? 'Editar Ideia' : 'Nova Ideia') : ''}
        size="lg"
      >
        {ideaModal && <IdeaForm idea={ideaModal} onSubmit={(data: Partial<SaasIdea>) => ideaModal.id ? handleUpdateIdea(ideaModal.id, data) : handleCreateIdea(data)} />}
      </Modal>

      {/* Project Tasks Table Drawer */}
      {projectTaskTable && (
        <ProjectTasksTable
          project={projectTaskTable}
          tasks={tasks}
          onClose={() => setProjectTaskTable(null)}
          onUpdateTask={handleUpdateTaskTable}
          onDeleteTask={handleDeleteTaskTable}
          onCreateTask={handleCreateTaskTable}
        />
      )}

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
                  if (confirmDelete.type === 'project') handleDeleteProject(confirmDelete.id);
                  else if (confirmDelete.type === 'task') handleDeleteTask(confirmDelete.id);
                  else if (confirmDelete.type === 'idea') handleDeleteIdea(confirmDelete.id);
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

// Project Kanban Component
function ProjectKanban({
  projects,
  getProjectProgress,
  getProjectTasks,
  onOpenDrawer,
  onOpenTaskTable,
}: {
  projects: SaasProject[];
  getProjectProgress: (id: string) => number;
  getProjectTasks: (id: string) => SaasTask[];
  onOpenDrawer: (project: SaasProject | null) => void;
  onOpenTaskTable: (project: SaasProject) => void;
}) {
  const statusOrder = ['ideia', 'mvp', 'em_desenvolvimento', 'producao', 'pausado'];

  const columns = statusOrder.map(status => {
    const columnProjects = projects.filter(p => p.status === status);
    return { status, projects: columnProjects };
  });

  return (
    <div className="flex gap-4 overflow-x-auto pb-4 -mx-4 px-4 scrollbar-thin">
      {columns.map(({ status, projects: columnProjects }) => (
        <div key={status} className="flex-shrink-0 w-80">
          <div className="flex items-center justify-between mb-3">
            <Badge>{status.replace('_', ' ')}</Badge>
            <span className="text-xs text-zinc-500">{columnProjects.length}</span>
          </div>
          <div className="space-y-3 min-h-[200px] surface-4 rounded-md p-2">
            {columnProjects.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8">Vazio</p>
            ) : (
              columnProjects.map(project => {
                const progress = getProjectProgress(project.id);
                const projectTasks = getProjectTasks(project.id);
                const pendingTasks = projectTasks.filter(t => !t.is_done).length;

                return (
                  <div key={project.id} className="elevated p-3.5 hover:border-surface-800 transition-colors drag-item">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-zinc-100 truncate">{project.name}</h3>
                        {project.description && (
                          <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">{project.description}</p>
                        )}
                      </div>
                      <button
                        onClick={() => onOpenDrawer(project)}
                        className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800 flex-shrink-0"
                        aria-label="Editar projeto"
                      >
                        <Edit className="w-3 h-3" />
                      </button>
                    </div>

                    {project.mrr_target && (
                      <div className="mt-2 flex items-center gap-2">
                        <span className="label">MRR Alvo</span>
                        <span className="kpi-value text-sm">{project.mrr_target.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })}</span>
                      </div>
                    )}

                    <div className="mt-2">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-zinc-500">Progresso</span>
                        <span className="text-zinc-400 tabular-nums">{progress}%</span>
                      </div>
                      <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-zinc-100 rounded-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-2 text-xs text-zinc-500">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {projectTasks.length - pendingTasks}/{projectTasks.length}
                      </span>
                      {pendingTasks > 0 && (
                        <span className="flex items-center gap-1 text-amber-400">
                          <Clock className="w-3 h-3" />
                          {pendingTasks} pendentes
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex gap-2">
                      {project.repo_url && (
                        <a href={project.repo_url} target="_blank" rel="noopener noreferrer" className="btn-secondary text-xs flex-1 justify-center gap-1">
                          <GitBranch className="w-3 h-3" />
                          Repo
                        </a>
                      )}
                      {project.deploy_url && (
                        <a href={project.deploy_url} target="_blank" rel="noopener noreferrer" className="btn-secondary text-xs flex-1 justify-center gap-1">
                          <Globe className="w-3 h-3" />
                          Deploy
                        </a>
                      )}
                      <button
                        onClick={() => onOpenTaskTable(project)}
                        className="btn-secondary text-xs flex-1 justify-center gap-1"
                      >
                        <List className="w-3 h-3" />
                        Tarefas
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <button
            onClick={() => onOpenDrawer({ id: '', name: '', description: '', status: status as any, repo_url: null, deploy_url: null, mrr_target: null, priority: 2, created_at: '', updated_at: '', user_id: '' })}
            className="w-full mt-3 btn-secondary text-xs gap-2 justify-center"
          >
            <Plus className="w-3 h-3" />
            Novo Projeto
          </button>
        </div>
      ))}
    </div>
  );
}

// Project Tasks Table Component
function ProjectTasksTable({
  project,
  tasks,
  onClose,
  onUpdateTask,
  onDeleteTask,
  onCreateTask,
}: {
  project: SaasProject;
  tasks: SaasTask[];
  onClose: () => void;
  onUpdateTask: (id: string, data: Partial<SaasTask>) => void;
  onDeleteTask: (id: string) => void;
  onCreateTask: (data: Partial<SaasTask>) => void;
}) {
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({ key: 'due_date', direction: 'asc' });
  const [filter, setFilter] = useState({ category: '', priority: '', isDone: '' });
  const [quickForm, setQuickForm] = useState({
    title: '',
    category: 'feature' as 'feature' | 'bug' | 'infra' | 'marketing',
    priority: 'media' as 'alta' | 'media' | 'baixa',
    due_date: '',
    notes: '',
  });

  const projectTasks = tasks.filter(t => t.project_id === project.id);

  const handleSort = (key: string) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const sortedTasks = [...projectTasks].sort((a, b) => {
    const aVal = a[sortConfig.key as keyof SaasTask];
    const bVal = b[sortConfig.key as keyof SaasTask];
    if (aVal === null || aVal === undefined) return 1;
    if (bVal === null || bVal === undefined) return -1;
    const comparison = String(aVal).localeCompare(String(bVal));
    return sortConfig.direction === 'asc' ? comparison : -comparison;
  });

  const filteredTasks = sortedTasks.filter(t => {
    if (filter.category && t.category !== filter.category) return false;
    if (filter.priority && t.priority !== filter.priority) return false;
    if (filter.isDone !== '' && t.is_done !== (filter.isDone === 'true')) return false;
    return true;
  });

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickForm.title.trim()) return;
    onCreateTask({
      ...quickForm,
      project_id: project.id,
      is_done: false,
    });
    setQuickForm({ title: '', category: 'feature', priority: 'media', due_date: '', notes: '' });
  };

  return (
    <Drawer
      isOpen={true}
      onClose={onClose}
      title={`Tarefas: ${project.name}`}
      size="xl"
    >
      <div className="space-y-4 h-full flex flex-col">
        {/* Quick Create */}
        <form onSubmit={handleQuickSubmit} className="elevated p-4 space-y-3 flex-shrink-0">
          <div className="flex gap-2 flex-wrap">
            <input
              type="text"
              value={quickForm.title}
              onChange={e => setQuickForm({...quickForm, title: e.target.value})}
              placeholder="Título da tarefa..."
              className="input flex-1 min-w-[200px]"
              required
            />
            <select
              value={quickForm.category}
              onChange={e => setQuickForm({...quickForm, category: e.target.value as any})}
              className="input w-32"
            >
              {TASK_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={quickForm.priority}
              onChange={e => setQuickForm({...quickForm, priority: e.target.value as any})}
              className="input w-28"
            >
              {TASK_PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            <DatePicker
              value={quickForm.due_date}
              onChange={v => setQuickForm({...quickForm, due_date: v})}
              placeholder="Vencimento"
              className="w-36"
            />
            <button type="submit" className="btn-primary whitespace-nowrap">
              <Plus className="w-3 h-3" />
              Adicionar
            </button>
          </div>
        </form>

        {/* Filters & Sort */}
        <div className="elevated p-4 flex-shrink-0">
          <div className="flex flex-wrap gap-3 items-end">
            <Select<string>
              label="Categoria"
              options={[{ value: '', label: 'Todas' }, ...TASK_CATEGORIES.map(c => ({ value: c, label: c }))]}
              value={filter.category}
              onValueChange={(v: string) => setFilter({ ...filter, category: v })}
            />
            <Select<string>
              label="Prioridade"
              options={[{ value: '', label: 'Todas' }, ...TASK_PRIORITIES.map(p => ({ value: p, label: p }))]}
              value={filter.priority}
              onValueChange={(v: string) => setFilter({ ...filter, priority: v })}
            />
            <Select<string>
              label="Status"
              options={[{ value: '', label: 'Todos' }, { value: 'true', label: 'Concluídas' }, { value: 'false', label: 'Pendentes' }]}
              value={filter.isDone}
              onValueChange={(v: string) => setFilter({ ...filter, isDone: v })}
            />
            {Object.values(filter).some(v => v) && (
              <button onClick={() => setFilter({ category: '', priority: '', isDone: '' })} className="btn-secondary text-xs">
                <X className="w-3 h-3" />
                Limpar
              </button>
            )}
          </div>
        </div>

        {/* Tasks Table */}
        <div className="elevated overflow-hidden flex-1 min-h-0">
          <div className="overflow-x-auto overflow-y-auto h-full">
            <table className="w-full text-left">
              <thead className="sticky top-0 surface-2 border-b border-zinc-800">
                <tr>
                  <th className="table-header w-8"></th>
                  <th className="table-header cursor-pointer hover:text-zinc-300" onClick={() => handleSort('title')}>
                    Tarefa {sortConfig.key === 'title' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                  </th>
                  <th className="table-header hidden md:table-cell cursor-pointer hover:text-zinc-300" onClick={() => handleSort('category')}>
                    Categoria {sortConfig.key === 'category' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                  </th>
                  <th className="table-header hidden lg:table-cell cursor-pointer hover:text-zinc-300" onClick={() => handleSort('priority')}>
                    Prioridade {sortConfig.key === 'priority' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                  </th>
                  <th className="table-header hidden xl:table-cell cursor-pointer hover:text-zinc-300" onClick={() => handleSort('due_date')}>
                    Vencimento {sortConfig.key === 'due_date' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                  </th>
                  <th className="table-header w-24">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-zinc-500 text-sm">Nenhuma tarefa encontrada</td>
                  </tr>
                ) : (
                  filteredTasks.map(task => (
                    <tr key={task.id} className="hover:bg-zinc-800/50 transition-colors">
                      <td className="table-cell">
                        <input
                          type="checkbox"
                          checked={task.is_done}
                          onChange={() => onUpdateTask(task.id, { is_done: !task.is_done })}
                          className="w-4 h-4 rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 bg-zinc-900"
                        />
                      </td>
                      <td className="table-cell font-medium {task.is_done ? 'line-through text-zinc-500' : 'text-zinc-100'}">
                        {task.title}
                        {task.notes && <p className="text-xs text-zinc-500 line-clamp-1 mt-0.5">{task.notes}</p>}
                      </td>
                      <td className="table-cell hidden md:table-cell"><Badge>{task.category}</Badge></td>
                      <td className="table-cell hidden lg:table-cell"><Badge>{task.priority}</Badge></td>
                      <td className="table-cell hidden xl:table-cell text-sm tabular-nums text-zinc-400">
                        {task.due_date ? format(parseISO(task.due_date), 'dd/MM/yyyy', { locale: ptBR }) : '-'}
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onUpdateTask(task.id, { is_done: !task.is_done })}
                            className="p-1 text-zinc-500 hover:text-emerald-400 rounded hover:bg-zinc-800"
                            aria-label={task.is_done ? 'Marcar pendente' : 'Marcar concluída'}
                          >
                            <CheckCircle2 className={`w-3 h-3 ${task.is_done ? 'text-emerald-400' : ''}`} />
                          </button>
                          <button
                            onClick={() => onDeleteTask(task.id)}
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
        </div>
      </div>
    </Drawer>
  );
}

// Tasks View Component
function TasksView({
  tasks,
  projects,
  filters,
  setFilters,
  onCreate,
  onUpdate,
  onDelete,
  onOpenModal
}: {
  tasks: SaasTask[];
  projects: SaasProject[];
  filters: any;
  setFilters: (f: any) => void;
  onCreate: (data: Partial<SaasTask>) => void;
  onUpdate: (id: string, data: Partial<SaasTask>) => void;
  onDelete: (item: { type: string; id: string; name: string }) => void;
  onOpenModal: (task: SaasTask | null) => void;
}) {
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProject, setQuickProject] = useState('');
  const [quickCategory, setQuickCategory] = useState<'feature' | 'bug' | 'infra' | 'marketing'>('feature');
  const [quickPriority, setQuickPriority] = useState<'alta' | 'media' | 'baixa'>('media');

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !quickProject) return;
    onCreate({
      title: quickTitle,
      project_id: quickProject,
      category: quickCategory,
      priority: quickPriority,
    });
    setQuickTitle('');
    setQuickProject('');
  };

  return (
    <div className="space-y-4">
      {/* Quick Capture Bar */}
      <form onSubmit={handleQuickCreate} className="elevated p-4 space-y-3">
        <div className="flex gap-2 flex-wrap">
          <input
            type="text"
            value={quickTitle}
            onChange={e => setQuickTitle(e.target.value)}
            placeholder="Título da tarefa..."
            className="input flex-1 min-w-[200px]"
          />
          <select
            value={quickProject}
            onChange={e => setQuickProject(e.target.value)}
            className="input w-40"
          >
            <option value="">Projeto</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select
            value={quickCategory}
            onChange={e => setQuickCategory(e.target.value as any)}
            className="input w-32"
          >
            {TASK_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={quickPriority}
            onChange={e => setQuickPriority(e.target.value as any)}
            className="input w-28"
          >
            {TASK_PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
          <button type="submit" className="btn-primary whitespace-nowrap">
            <Plus className="w-3 h-3" />
            Adicionar
          </button>
        </div>
      </form>

      {/* Filters */}
      <div className="elevated p-4">
        <div className="flex flex-wrap gap-3">
          <Select<string>
            label="Projeto"
            options={[{ value: '', label: 'Todos' }, ...projects.map(p => ({ value: p.id, label: p.name }))]}
            value={filters.projectId}
            onValueChange={(v: string) => setFilters({ ...filters, projectId: v })}
          />
          <Select<SaasTask['category'] | ''>
            label="Categoria"
            options={[{ value: '', label: 'Todas' }, ...TASK_CATEGORIES.map(c => ({ value: c, label: c }))]}
            value={filters.category}
            onValueChange={(v: SaasTask['category'] | '') => setFilters({ ...filters, category: v })}
          />
          <Select<SaasTask['priority'] | ''>
            label="Prioridade"
            options={[{ value: '', label: 'Todas' }, ...TASK_PRIORITIES.map(p => ({ value: p, label: p }))]}
            value={filters.priority}
            onValueChange={(v: SaasTask['priority'] | '') => setFilters({ ...filters, priority: v })}
          />
          <Select<string>
            label="Status"
            options={[{ value: '', label: 'Todos' }, { value: 'true', label: 'Concluídas' }, { value: 'false', label: 'Pendentes' }]}
            value={filters.isDone}
            onValueChange={(v: string) => setFilters({ ...filters, isDone: v })}
          />
          {Object.values(filters).some(v => v) && (
            <button onClick={() => setFilters({ projectId: '', category: '', priority: '', isDone: '' })} className="btn-secondary self-end">
              <X className="w-3 h-3" />
              Limpar
            </button>
          )}
        </div>
      </div>

      {/* Tasks List */}
      <div className="elevated overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="table-header w-8"></th>
                <th className="table-header">Tarefa</th>
                <th className="table-header hidden md:table-cell">Projeto</th>
                <th className="table-header hidden lg:table-cell">Categoria</th>
                <th className="table-header hidden lg:table-cell">Prioridade</th>
                <th className="table-header hidden xl:table-cell">Vencimento</th>
                <th className="table-header w-32">Ações</th>
              </tr>
            </thead>
            <tbody>
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-zinc-500 text-sm">Nenhuma tarefa encontrada</td>
                </tr>
              ) : (
                tasks.map(task => {
                  const project = projects.find(p => p.id === task.project_id);

                  return (
                    <tr key={task.id} className="hover:bg-zinc-800/50 transition-colors">
                      <td className="table-cell">
                        <input
                          type="checkbox"
                          checked={task.is_done}
                          onChange={() => onUpdate(task.id, { is_done: !task.is_done })}
                          className="w-4 h-4 rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 bg-zinc-900"
                        />
                      </td>
                      <td className="table-cell font-medium {task.is_done ? 'line-through text-zinc-500' : 'text-zinc-100'}">
                        {task.title}
                        {task.notes && <p className="text-xs text-zinc-500 line-clamp-1 mt-0.5">{task.notes}</p>}
                      </td>
                      <td className="table-cell hidden md:table-cell text-zinc-400 text-sm">{project?.name || '-'}</td>
                      <td className="table-cell hidden lg:table-cell"><Badge>{task.category}</Badge></td>
                      <td className="table-cell hidden lg:table-cell"><Badge>{task.priority}</Badge></td>
                      <td className="table-cell hidden xl:table-cell text-sm tabular-nums text-zinc-400">
                        {task.due_date ? format(parseISO(task.due_date), 'dd/MM/yyyy', { locale: ptBR }) : '-'}
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onOpenModal(task)}
                            className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                            aria-label="Editar"
                          >
                            <Edit className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => onDelete({ type: 'task', id: task.id, name: task.title })}
                            className="p-1 text-zinc-500 hover:text-rose-400 rounded hover:bg-zinc-800"
                            aria-label="Excluir"
                          >
                            <Trash2 className="w-3 h-3" />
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
      </div>
    </div>
  );
}

// Ideas View Component
function IdeasView({
  ideas,
  onPromote,
  onDelete,
  onOpenModal
}: {
  ideas: SaasIdea[];
  onPromote: (idea: SaasIdea) => void;
  onDelete: (item: { type: string; id: string; name: string }) => void;
  onOpenModal: (idea: SaasIdea | null) => void;
}) {
  return (
    <div className="space-y-4">
      {/* Quick Capture */}
      <div className="elevated p-4">
        <button
          onClick={() => onOpenModal({ id: '', title: '', problem_statement: '', target_audience: '', monetization_model: '', potential_score: 3, effort_score: 3, status: 'nova', promoted_project_id: null, created_at: '', user_id: '' })}
          className="btn-secondary w-full justify-start gap-2"
        >
          <Plus className="w-4 h-4" />
          Nova Ideia
        </button>
      </div>

      {/* Ideas Table */}
      <div className="elevated overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="table-header">Ideia</th>
                <th className="table-header hidden md:table-cell">Problema</th>
                <th className="table-header hidden lg:table-cell">Público</th>
                <th className="table-header hidden lg:table-cell">Modelo</th>
                <th className="table-header text-center w-20">Potencial</th>
                <th className="table-header text-center w-20">Esforço</th>
                <th className="table-header hidden xl:table-cell">Status</th>
                <th className="table-header w-32">Ações</th>
              </tr>
            </thead>
            <tbody>
              {ideas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-zinc-500 text-sm">Nenhuma ideia cadastrada</td>
                </tr>
              ) : (
                ideas.map(idea => (
                  <tr key={idea.id} className="hover:bg-zinc-800/50 transition-colors">
                    <td className="table-cell font-medium text-zinc-100">{idea.title}</td>
                    <td className="table-cell hidden md:table-cell text-zinc-400 text-sm line-clamp-1 max-w-[200px]">{idea.problem_statement}</td>
                    <td className="table-cell hidden lg:table-cell text-zinc-400 text-sm">{idea.target_audience}</td>
                    <td className="table-cell hidden lg:table-cell text-zinc-400 text-sm">{idea.monetization_model}</td>
                    <td className="table-cell text-center">
                      <div className="flex items-center justify-center gap-0.5">
                        {[1,2,3,4,5].map(n => (
                          <Star key={n} className={`w-3 h-3 ${n <= idea.potential_score ? 'fill-current text-amber-400' : 'text-zinc-700'}`} />
                        ))}
                      </div>
                    </td>
                    <td className="table-cell text-center">
                      <div className="flex items-center justify-center gap-0.5">
                        {[1,2,3,4,5].map(n => (
                          <Zap key={n} className={`w-3 h-3 ${n <= idea.effort_score ? 'fill-current text-rose-400' : 'text-zinc-700'}`} />
                        ))}
                      </div>
                    </td>
                    <td className="table-cell hidden xl:table-cell"><Badge>{idea.status}</Badge></td>
                    <td className="table-cell">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => onOpenModal(idea)}
                          className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                          aria-label="Editar"
                        >
                          <Edit className="w-3 h-3" />
                        </button>
                        {idea.status !== 'promovida' && (
                          <button
                            onClick={() => onPromote(idea)}
                            className="p-1 text-zinc-500 hover:text-emerald-400 rounded hover:bg-zinc-800"
                            aria-label="Promover para Projeto"
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          onClick={() => onDelete({ type: 'idea', id: idea.id, name: idea.title })}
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
      </div>
    </div>
  );
}

// Project Form
function ProjectForm({ project, onSubmit }: { project: SaasProject; onSubmit: (data: Partial<SaasProject>) => void }) {
  const [form, setForm] = useState({
    name: project.name || '',
    description: project.description || '',
    status: project.status || 'ideia',
    repo_url: project.repo_url || '',
    deploy_url: project.deploy_url || '',
    mrr_target: project.mrr_target?.toString() || '',
    priority: project.priority?.toString() || '2',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      name: form.name,
      description: form.description || null,
      status: form.status as any,
      repo_url: form.repo_url || null,
      deploy_url: form.deploy_url || null,
      mrr_target: form.mrr_target ? parseFloat(form.mrr_target) : null,
      priority: parseInt(form.priority),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Nome do Projeto" value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
      <Textarea label="Descrição" value={form.description} onChange={e => setForm({...form, description: e.target.value})} rows={3} />
      <Select<SaasProject['status']>
        label="Status"
        options={STATUS_OPTIONS}
        value={form.status}
        onValueChange={(v: SaasProject['status']) => setForm({...form, status: v})}
      />
      <div className="grid grid-cols-2 gap-4">
        <Input label="MRR Alvo (BRL/mês)" type="number" step="0.01" value={form.mrr_target} onChange={e => setForm({...form, mrr_target: e.target.value})} />
        <Select<string>
          label="Prioridade"
          options={[{value:'1',label:'Alta'},{value:'2',label:'Média'},{value:'3',label:'Baixa'}]}
          value={form.priority}
          onValueChange={(v: string) => setForm({...form, priority: v})}
        />
      </div>
      <Input label="URL do Repositório" type="url" value={form.repo_url} onChange={e => setForm({...form, repo_url: e.target.value})} placeholder="https://github.com/..." />
      <Input label="URL de Deploy" type="url" value={form.deploy_url} onChange={e => setForm({...form, deploy_url: e.target.value})} placeholder="https://vercel.app/..." />
      <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
        <button type="button" onClick={() => onSubmit({ _cancel: true } as Partial<SaasProject> & { _cancel?: boolean })} className="btn-secondary">Cancelar</button>
        <button type="submit" className="btn-primary">{project.id ? 'Salvar' : 'Criar'}</button>
      </div>
    </form>
  );
}

// Task Form
function TaskForm({ task, projects, onSubmit }: { task: SaasTask; projects: SaasProject[]; onSubmit: (data: Partial<SaasTask>) => void }) {
  const [form, setForm] = useState({
    title: task.title || '',
    project_id: task.project_id || '',
    category: task.category || 'feature',
    priority: task.priority || 'media',
    due_date: task.due_date || '',
    notes: task.notes || '',
    is_done: task.is_done || false,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      title: form.title,
      project_id: form.project_id,
      category: form.category as 'feature' | 'bug' | 'infra' | 'marketing',
      priority: form.priority as 'alta' | 'media' | 'baixa',
      due_date: form.due_date || null,
      notes: form.notes || null,
      is_done: form.is_done,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Título" value={form.title} onChange={e => setForm({...form, title: e.target.value})} required />
      <Select
        label="Projeto"
        options={projects.map(p => ({ value: p.id, label: p.name }))}
        value={form.project_id}
        onValueChange={(v: string) => setForm({...form, project_id: v})}
        required
      />
      <div className="grid grid-cols-2 gap-4">
        <Select label="Categoria" options={TASK_CATEGORIES.map(c => ({ value: c, label: c }))} value={form.category} onValueChange={(v: string) => setForm({...form, category: v as 'feature' | 'bug' | 'infra' | 'marketing'})} />
        <Select label="Prioridade" options={TASK_PRIORITIES.map(p => ({ value: p, label: p }))} value={form.priority} onValueChange={(v: string) => setForm({...form, priority: v as 'alta' | 'media' | 'baixa'})} />
      </div>
      <DatePicker label="Data de Vencimento" value={form.due_date} onChange={v => setForm({...form, due_date: v})} />
      <Textarea label="Observações" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} rows={3} />
      <label className="flex items-center gap-2 text-sm text-zinc-300">
        <input
          type="checkbox"
          checked={form.is_done}
          onChange={e => setForm({...form, is_done: e.target.checked})}
          className="w-4 h-4 rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 bg-zinc-900"
        />
        Concluída
      </label>
      <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
        <button type="button" onClick={() => onSubmit({ _cancel: true } as Partial<SaasTask> & { _cancel?: boolean })} className="btn-secondary">Cancelar</button>
        <button type="submit" className="btn-primary">{task.id ? 'Salvar' : 'Criar'}</button>
      </div>
    </form>
  );
}

// Idea Form
function IdeaForm({ idea, onSubmit }: { idea: SaasIdea; onSubmit: (data: Partial<SaasIdea>) => void }) {
  const [form, setForm] = useState({
    title: idea.title || '',
    problem_statement: idea.problem_statement || '',
    target_audience: idea.target_audience || '',
    monetization_model: idea.monetization_model || '',
    potential_score: idea.potential_score || 3,
    effort_score: idea.effort_score || 3,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      title: form.title,
      problem_statement: form.problem_statement,
      target_audience: form.target_audience,
      monetization_model: form.monetization_model,
      potential_score: form.potential_score,
      effort_score: form.effort_score,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Título da Ideia" value={form.title} onChange={e => setForm({...form, title: e.target.value})} required />
      <Textarea label="Declaração do Problema" value={form.problem_statement} onChange={e => setForm({...form, problem_statement: e.target.value})} rows={3} required />
      <Textarea label="Público-Alvo" value={form.target_audience} onChange={e => setForm({...form, target_audience: e.target.value})} rows={2} required />
      <Textarea label="Modelo de Monetização" value={form.monetization_model} onChange={e => setForm({...form, monetization_model: e.target.value})} rows={2} required />
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="label">Potencial (1-5)</label>
          <div className="flex gap-1">
            {[1,2,3,4,5].map(n => (
              <button
                key={n}
                type="button"
                onClick={() => setForm({...form, potential_score: n})}
                className={`w-10 h-10 rounded border-2 font-medium text-sm transition-colors ${
                  form.potential_score === n
                    ? 'border-amber-400 bg-amber-500/10 text-amber-400'
                    : 'border-zinc-700 text-zinc-400 hover:border-zinc-600'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="label">Esforço (1-5)</label>
          <div className="flex gap-1">
            {[1,2,3,4,5].map(n => (
              <button
                key={n}
                type="button"
                onClick={() => setForm({...form, effort_score: n})}
                className={`w-10 h-10 rounded border-2 font-medium text-sm transition-colors ${
                  form.effort_score === n
                    ? 'border-rose-400 bg-rose-500/10 text-rose-400'
                    : 'border-zinc-700 text-zinc-400 hover:border-zinc-600'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
        <button type="button" onClick={() => {}} className="btn-secondary">Cancelar</button>
        <button type="submit" className="btn-primary">{idea.id ? 'Salvar' : 'Criar'}</button>
      </div>
    </form>
  );
}