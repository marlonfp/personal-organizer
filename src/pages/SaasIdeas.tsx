import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { SaasIdea, SaasProject, SaasTask } from '../types';
import {
  Plus, Trash2, Edit, ArrowRight, GitBranch, Globe,
  X,
  Star, Zap, Clock,
  List, Lightbulb, FolderKanban, CheckCircle2,
  Save, Search
} from 'lucide-react';
import { format, parseISO, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { DatePicker } from '../components/DatePicker';
import { Modal } from '../components/Modal';
import { Drawer } from '../components/Drawer';
import { FormField } from '../components/FormField';
import { FormSection, FormGrid, FormActions } from '../components/FormSection';
import { useFormPersistence, createFormStorageKey } from '../hooks/useFormPersistence';

const STATUS_OPTIONS: Array<{ value: SaasProject['status']; label: string }> = [
  { value: 'ideia', label: 'Ideia' },
  { value: 'mvp', label: 'MVP' },
  { value: 'em_desenvolvimento', label: 'Em Desenvolvimento' },
  { value: 'producao', label: 'Produção' },
  { value: 'pausado', label: 'Pausado' },
];

const TASK_CATEGORIES = ['feature', 'bug', 'infra', 'marketing'] as const;
const TASK_PRIORITIES = ['alta', 'media', 'baixa'] as const;

// Memoized initial data to prevent new object references on each render
const PROJECT_INITIAL_DATA: ProjectFormData = {
  name: '',
  description: '',
  status: 'ideia',
  repo_url: '',
  deploy_url: '',
  mrr_target: '',
  priority: '2',
};

const TASK_INITIAL_DATA: TaskFormData = {
  title: '',
  project_id: '',
  category: 'feature',
  priority: 'media',
  due_date: '',
  notes: '',
  is_done: false,
};

const IDEA_INITIAL_DATA: IdeaFormData = {
  title: '',
  problem_statement: '',
  target_audience: '',
  monetization_model: '',
  potential_score: 3,
  effort_score: 3,
};

interface ProjectFormData {
  name: string;
  description: string;
  status: SaasProject['status'];
  repo_url: string;
  deploy_url: string;
  mrr_target: string;
  priority: string;
}

interface TaskFormData {
  title: string;
  project_id: string;
  category: SaasTask['category'];
  priority: SaasTask['priority'];
  due_date: string;
  notes: string;
  is_done: boolean;
}

interface IdeaFormData {
  title: string;
  problem_statement: string;
  target_audience: string;
  monetization_model: string;
  potential_score: number;
  effort_score: number;
}

function Badge({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const baseClasses = 'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border';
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
    <span className={`${baseClasses} ${statusColors[key] || 'bg-zinc-800/50 text-zinc-400 border-zinc-700/50'} ${className}`}>
      {children}
    </span>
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
    search: '',
    projectId: '',
    category: '',
    priority: '',
    isDone: '',
  });

  // Persistence hooks
  const projectStorageKey = createFormStorageKey('saas', 'project');
  const {
    formData: projectFormData,
    updateField: updateProjectField,
    clear: clearProjectForm,
    reset: resetProjectForm,
  } = useFormPersistence<ProjectFormData>({
    storageKey: projectStorageKey,
    initialData: PROJECT_INITIAL_DATA,
  });

  const taskStorageKey = createFormStorageKey('saas', 'task');
  const {
    formData: taskFormData,
    updateField: updateTaskField,
    clear: clearTaskForm,
    reset: resetTaskForm,
  } = useFormPersistence<TaskFormData>({
    storageKey: taskStorageKey,
    initialData: TASK_INITIAL_DATA,
  });

  const ideaStorageKey = createFormStorageKey('saas', 'idea');
  const {
    formData: ideaFormData,
    updateField: updateIdeaField,
    clear: clearIdeaForm,
    reset: resetIdeaForm,
  } = useFormPersistence<IdeaFormData>({
    storageKey: ideaStorageKey,
    initialData: IDEA_INITIAL_DATA,
  });

  useEffect(() => {
    if (!user) return;
    loadAllData(true);
  }, [user]);

  const loadAllData = async (showLoading = false) => {
    if (!user) return;
    if (showLoading) setLoading(true);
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
      if (showLoading) setLoading(false);
    }
  };

  // Project actions
  const handleCreateProject = async (data: Partial<SaasProject>) => {
    if ('_cancel' in data) { setProjectDrawer(null); clearProjectForm(); return; }
    if (!user) return;
    const { error } = await supabase.from('saas_projects').insert({
      ...data,
      user_id: user.id,
      status: data.status || 'ideia',
      priority: data.priority || 2,
    } as any);
    if (!error) { loadAllData(); setProjectDrawer(null); clearProjectForm(); }
  };

  const handleUpdateProject = async (id: string, data: Partial<SaasProject>) => {
    if ('_cancel' in data) { setProjectDrawer(null); clearProjectForm(); return; }
    const { error } = await supabase.from('saas_projects').update(data).eq('id', id);
    if (!error) { loadAllData(); setProjectDrawer(null); clearProjectForm(); }
  };

  const handleDeleteProject = async (id: string) => {
    await supabase.from('saas_projects').delete().eq('id', id);
    loadAllData();
    setConfirmDelete(null);
  };

  // Task actions
  const handleCreateTask = async (data: Partial<SaasTask>) => {
    if ('_cancel' in data) { setTaskModal(null); clearTaskForm(); return; }
    if (!user) return;
    const { error } = await supabase.from('saas_tasks').insert({
      ...data,
      due_date: data.due_date || null,
      notes: data.notes || null,
      user_id: user.id,
      is_done: false,
    } as any);
    if (!error) { loadAllData(); setTaskModal(null); clearTaskForm(); }
  };

  const handleUpdateTask = async (id: string, data: Partial<SaasTask>) => {
    if ('_cancel' in data) { setTaskModal(null); clearTaskForm(); return; }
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
      due_date: data.due_date || null,
      notes: data.notes || null,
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
    if (!error) { loadAllData(); setIdeaModal(null); clearIdeaForm(); }
  };

  const handleUpdateIdea = async (id: string, data: Partial<SaasIdea>) => {
    const { error } = await supabase.from('saas_ideas').update(data).eq('id', id);
    if (!error) { loadAllData(); setIdeaModal(null); clearIdeaForm(); }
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

  const normalizedSearch = taskFilters.search.trim().toLowerCase();
  const filteredTasks = tasks.filter(t => {
    if (taskFilters.projectId && t.project_id !== taskFilters.projectId) return false;
    if (taskFilters.category && t.category !== taskFilters.category) return false;
    if (taskFilters.priority && t.priority !== taskFilters.priority) return false;
    if (taskFilters.isDone !== '' && t.is_done !== (taskFilters.isDone === 'true')) return false;
    if (normalizedSearch) {
      const projectName = projects.find(p => p.id === t.project_id)?.name || '';
      const haystack = [t.title, t.notes || '', projectName, t.category, t.priority]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedSearch)) return false;
    }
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

  // Form handlers
  const openProjectDrawer = (project?: SaasProject | null) => {
    if (project && project.id) {
      resetProjectForm();
      Object.entries({
        name: project.name || '',
        description: project.description || '',
        status: project.status || 'ideia',
        repo_url: project.repo_url || '',
        deploy_url: project.deploy_url || '',
        mrr_target: project.mrr_target?.toString() || '',
        priority: project.priority?.toString() || '2',
      }).forEach(([key, value]) => {
        updateProjectField(key as keyof ProjectFormData, value);
      });
      setProjectDrawer(project);
    } else {
      clearProjectForm();
      setProjectDrawer({ id: '', name: '', description: '', status: 'ideia', repo_url: null, deploy_url: null, mrr_target: null, priority: 2, created_at: '', updated_at: '', user_id: '' });
    }
  };

  const openTaskModal = (task?: SaasTask | null) => {
    if (task && task.id) {
      resetTaskForm();
      Object.entries({
        title: task.title || '',
        project_id: task.project_id || '',
        category: task.category || 'feature',
        priority: task.priority || 'media',
        due_date: task.due_date || '',
        notes: task.notes || '',
        is_done: task.is_done || false,
      }).forEach(([key, value]) => {
        updateTaskField(key as keyof TaskFormData, value as string);
      });
      setTaskModal(task);
    } else {
      clearTaskForm();
      setTaskModal({ id: '', title: '', project_id: '', category: 'feature', priority: 'media', due_date: null, notes: '', is_done: false, created_at: '', user_id: '' });
    }
  };

  const openIdeaModal = (idea?: SaasIdea | null) => {
    if (idea && idea.id) {
      resetIdeaForm();
      Object.entries({
        title: idea.title || '',
        problem_statement: idea.problem_statement || '',
        target_audience: idea.target_audience || '',
        monetization_model: idea.monetization_model || '',
        potential_score: idea.potential_score || 3,
        effort_score: idea.effort_score || 3,
      }).forEach(([key, value]) => {
        updateIdeaField(key as keyof IdeaFormData, value as string | number);
      });
      setIdeaModal(idea);
    } else {
      clearIdeaForm();
      setIdeaModal({ id: '', title: '', problem_statement: '', target_audience: '', monetization_model: '', potential_score: 3, effort_score: 3, status: 'nova', promoted_project_id: null, created_at: '', user_id: '' });
    }
  };

  const handleProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      name: projectFormData.name,
      description: projectFormData.description || null,
      status: projectFormData.status as any,
      repo_url: projectFormData.repo_url || null,
      deploy_url: projectFormData.deploy_url || null,
      mrr_target: projectFormData.mrr_target ? parseFloat(projectFormData.mrr_target) : null,
      priority: parseInt(projectFormData.priority),
    };

    if (projectDrawer?.id) {
      handleUpdateProject(projectDrawer.id, data);
    } else {
      handleCreateProject(data);
    }
  };

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      title: taskFormData.title,
      project_id: taskFormData.project_id,
      category: taskFormData.category as 'feature' | 'bug' | 'infra' | 'marketing',
      priority: taskFormData.priority as 'alta' | 'media' | 'baixa',
      due_date: taskFormData.due_date || null,
      notes: taskFormData.notes || null,
      is_done: taskFormData.is_done,
    };

    if (taskModal?.id) {
      handleUpdateTask(taskModal.id, data);
    } else {
      handleCreateTask(data);
    }
  };

  const handleIdeaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      title: ideaFormData.title,
      problem_statement: ideaFormData.problem_statement,
      target_audience: ideaFormData.target_audience,
      monetization_model: ideaFormData.monetization_model,
      potential_score: ideaFormData.potential_score,
      effort_score: ideaFormData.effort_score,
    };

    if (ideaModal?.id) {
      handleUpdateIdea(ideaModal.id, data);
    } else {
      handleCreateIdea(data);
    }
  };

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
              ? 'zinc-900/80 text-zinc-50 border-l-2 border-indigo-400'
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
              ? 'zinc-900/80 text-zinc-50 border-l-2 border-indigo-400'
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
              ? 'zinc-900/80 text-zinc-50 border-l-2 border-indigo-400'
              : 'text-zinc-400 hover:text-zinc-50 hover:bg-zinc-800/60'
          }`}
        >
          <Lightbulb className="w-4 h-4" strokeWidth={1.75} />
          Banco de Ideias
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'projects' && (
        <div className="space-y-6">
          <ProjectKanban
            projects={projects}
            getProjectProgress={getProjectProgress}
            getProjectTasks={getProjectTasks}
            onOpenDrawer={openProjectDrawer}
            onOpenTaskTable={setProjectTaskTable}
          />
          <AllTasksTable
            tasks={filteredTasks}
            totalCount={tasks.length}
            projects={projects}
            filters={taskFilters}
            setFilters={setTaskFilters}
            onUpdate={handleUpdateTask}
            onDelete={setConfirmDelete}
            onOpenModal={openTaskModal}
          />
        </div>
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
          onOpenModal={openTaskModal}
        />
      )}

      {activeTab === 'ideas' && (
        <IdeasView
          ideas={ideas}
          onPromote={handlePromoteIdea}
          onDelete={setConfirmDelete}
          onOpenModal={openIdeaModal}
        />
      )}

      {/* Project Drawer */}
      <Drawer
        isOpen={!!projectDrawer}
        onClose={() => { setProjectDrawer(null); clearProjectForm(); }}
        title={projectDrawer ? (projectDrawer.id ? 'Editar Projeto' : 'Novo Projeto') : ''}
        size="lg"
      >
        <form onSubmit={handleProjectSubmit} className="space-y-4">
          <FormSection title="Informações Básicas">
            <FormField
              label="Nome do Projeto"
              value={projectFormData.name}
              onChange={(v: string) => updateProjectField('name', v)}
              required
            />
            <FormField
              label="Descrição"
              type="textarea"
              value={projectFormData.description}
              onChange={(v: string) => updateProjectField('description', v)}
              rows={3}
            />
          </FormSection>

          <FormSection title="Configurações">
            <FormField
              label="Status"
              type="select"
              value={projectFormData.status}
              onChange={(v: string) => updateProjectField('status', v as any)}
              options={STATUS_OPTIONS}
            />
            <FormGrid cols={2}>
              <FormField
                label="MRR Alvo (BRL/mês)"
                type="number"
                step="0.01"
                value={projectFormData.mrr_target}
                onChange={(v: string) => updateProjectField('mrr_target', v)}
                placeholder="0.00"
              />
              <FormField
                label="Prioridade"
                type="select"
                value={projectFormData.priority}
                onChange={(v: string) => updateProjectField('priority', v)}
                options={[{ value: '1', label: 'Alta' }, { value: '2', label: 'Média' }, { value: '3', label: 'Baixa' }]}
              />
            </FormGrid>
            <FormField
              label="URL do Repositório"
              type="url"
              value={projectFormData.repo_url}
              onChange={(v: string) => updateProjectField('repo_url', v)}
              placeholder="https://github.com/..."
            />
            <FormField
              label="URL de Deploy"
              type="url"
              value={projectFormData.deploy_url}
              onChange={(v: string) => updateProjectField('deploy_url', v)}
              placeholder="https://vercel.app/..."
            />
          </FormSection>

          <FormActions>
            <button type="button" onClick={() => { setProjectDrawer(null); clearProjectForm(); }} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">
              <Save className="w-3 h-3" />
              {projectDrawer?.id ? 'Salvar' : 'Criar'}
            </button>
          </FormActions>
        </form>
      </Drawer>

      {/* Task Modal */}
      <Modal
        isOpen={!!taskModal}
        onClose={() => { setTaskModal(null); clearTaskForm(); }}
        title={taskModal ? (taskModal.id ? 'Editar Tarefa' : 'Nova Tarefa') : ''}
        size="md"
      >
        <form onSubmit={handleTaskSubmit} className="space-y-4">
          <FormSection title="Dados da Tarefa">
            <FormField
              label="Título"
              value={taskFormData.title}
              onChange={(v: string) => updateTaskField('title', v)}
              required
            />
            <FormField
              label="Projeto"
              type="select"
              value={taskFormData.project_id}
              onChange={(v: string) => updateTaskField('project_id', v)}
              options={projects.map(p => ({ value: p.id, label: p.name }))}
              required
            />
            <FormGrid cols={2}>
              <FormField
                label="Categoria"
                type="select"
                value={taskFormData.category}
                onChange={(v: string) => updateTaskField('category', v as any)}
                options={TASK_CATEGORIES.map(c => ({ value: c, label: c }))}
              />
              <FormField
                label="Prioridade"
                type="select"
                value={taskFormData.priority}
                onChange={(v: string) => updateTaskField('priority', v as any)}
                options={TASK_PRIORITIES.map(p => ({ value: p, label: p }))}
              />
            </FormGrid>
            <DatePicker
              label="Data de Vencimento"
              value={taskFormData.due_date}
              onChange={v => updateTaskField('due_date', v)}
            />
            <FormField
              label="Observações"
              type="textarea"
              value={taskFormData.notes}
              onChange={(v: string) => updateTaskField('notes', v)}
              rows={3}
            />
            <label className="flex items-center gap-2 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={taskFormData.is_done}
                onChange={e => updateTaskField('is_done', e.target.checked)}
                className="w-4 h-4 rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 bg-zinc-900"
              />
              Concluída
            </label>
          </FormSection>

          <FormActions>
            <button type="button" onClick={() => { setTaskModal(null); clearTaskForm(); }} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">
              <Save className="w-3 h-3" />
              {taskModal?.id ? 'Salvar' : 'Criar'}
            </button>
          </FormActions>
        </form>
      </Modal>

      {/* Idea Modal */}
      <Modal
        isOpen={!!ideaModal}
        onClose={() => { setIdeaModal(null); clearIdeaForm(); }}
        title={ideaModal ? (ideaModal.id ? 'Editar Ideia' : 'Nova Ideia') : ''}
        size="lg"
      >
        <form onSubmit={handleIdeaSubmit} className="space-y-4">
          <FormSection title="Informações da Ideia">
            <FormField
              label="Título da Ideia"
              value={ideaFormData.title}
              onChange={(v: string) => updateIdeaField('title', v)}
              required
            />
            <FormField
              label="Declaração do Problema"
              type="textarea"
              value={ideaFormData.problem_statement}
              onChange={(v: string) => updateIdeaField('problem_statement', v)}
              rows={3}
              required
            />
            <FormField
              label="Público-Alvo"
              type="textarea"
              value={ideaFormData.target_audience}
              onChange={(v: string) => updateIdeaField('target_audience', v)}
              rows={2}
              required
            />
            <FormField
              label="Modelo de Monetização"
              type="textarea"
              value={ideaFormData.monetization_model}
              onChange={(v: string) => updateIdeaField('monetization_model', v)}
              rows={2}
              required
            />
          </FormSection>

          <FormSection title="Avaliação">
            <FormGrid cols={2}>
              <div className="space-y-1.5">
                <label className="label">Potencial (1-5)</label>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(n => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => updateIdeaField('potential_score', n)}
                      className={`w-10 h-10 rounded border-2 font-medium text-sm transition-colors ${
                        ideaFormData.potential_score === n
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
                      onClick={() => updateIdeaField('effort_score', n)}
                      className={`w-10 h-10 rounded border-2 font-medium text-sm transition-colors ${
                        ideaFormData.effort_score === n
                          ? 'border-rose-400 bg-rose-500/10 text-rose-400'
                          : 'border-zinc-700 text-zinc-400 hover:border-zinc-600'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </FormGrid>
          </FormSection>

          <FormActions>
            <button type="button" onClick={() => { setIdeaModal(null); clearIdeaForm(); }} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">
              <Save className="w-3 h-3" />
              {ideaModal?.id ? 'Salvar' : 'Criar'}
            </button>
          </FormActions>
        </form>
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
          <div className="space-y-3 min-h-[200px] zinc-700 rounded-md p-2">
            {columnProjects.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8">Vazio</p>
            ) : (
              columnProjects.map(project => {
                const progress = getProjectProgress(project.id);
                const projectTasks = getProjectTasks(project.id);
                const pendingTasks = projectTasks.filter(t => !t.is_done).length;

                return (
                  <div key={project.id} className="elevated p-3.5 hover:border-zinc-950-800 transition-colors drag-item">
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
            <FormField
              label="Título"
              value={quickForm.title}
              onChange={(v: string) => setQuickForm({...quickForm, title: v})}
              placeholder="Título da tarefa..."
              className="flex-1 min-w-[200px]"
              required
            />
            <FormField
              label="Categoria"
              type="select"
              value={quickForm.category}
              onChange={(v: string) => setQuickForm({...quickForm, category: v as any})}
              options={TASK_CATEGORIES.map(c => ({ value: c, label: c }))}
              className="w-32"
            />
            <FormField
              label="Prioridade"
              type="select"
              value={quickForm.priority}
              onChange={(v: string) => setQuickForm({...quickForm, priority: v as any})}
              options={TASK_PRIORITIES.map(p => ({ value: p, label: p }))}
              className="w-28"
            />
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
            <FormField
              label="Categoria"
              type="select"
              value={filter.category}
              onChange={(v: string) => setFilter({ ...filter, category: v })}
              options={[{ value: '', label: 'Todas' }, ...TASK_CATEGORIES.map(c => ({ value: c, label: c }))]}
            />
            <FormField
              label="Prioridade"
              type="select"
              value={filter.priority}
              onChange={(v: string) => setFilter({ ...filter, priority: v })}
              options={[{ value: '', label: 'Todas' }, ...TASK_PRIORITIES.map(p => ({ value: p, label: p }))]}
            />
            <FormField
              label="Status"
              type="select"
              value={filter.isDone}
              onChange={(v: string) => setFilter({ ...filter, isDone: v })}
              options={[{ value: '', label: 'Todos' }, { value: 'true', label: 'Concluídas' }, { value: 'false', label: 'Pendentes' }]}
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
              <thead className="sticky top-0 bg-zinc-900 border-b border-zinc-800">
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

// All Tasks Table Component (shown below Kanban columns)
function AllTasksTable({
  tasks,
  totalCount,
  projects,
  filters,
  setFilters,
  onUpdate,
  onDelete,
  onOpenModal,
}: {
  tasks: SaasTask[];
  totalCount: number;
  projects: SaasProject[];
  filters: { search: string; projectId: string; category: string; priority: string; isDone: string };
  setFilters: React.Dispatch<React.SetStateAction<{ search: string; projectId: string; category: string; priority: string; isDone: string }>>;
  onUpdate: (id: string, data: Partial<SaasTask>) => void;
  onDelete: (item: { type: string; id: string; name: string }) => void;
  onOpenModal: (task: SaasTask | null) => void;
}) {
  const [sortConfig, setSortConfig] = useState<{
    key: 'title' | 'project' | 'category' | 'priority' | 'due_date';
    direction: 'asc' | 'desc';
  }>({ key: 'due_date', direction: 'asc' });

  const projectMap = new Map(projects.map(p => [p.id, p.name]));

  const handleSort = (key: 'title' | 'project' | 'category' | 'priority' | 'due_date') => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const sortedTasks = [...tasks].sort((a, b) => {
    if (sortConfig.key === 'due_date') {
      const aDate = a.due_date ? parseISO(a.due_date) : null;
      const bDate = b.due_date ? parseISO(b.due_date) : null;
      const aValid = aDate !== null && isValid(aDate);
      const bValid = bDate !== null && isValid(bDate);

      if (aValid && bValid) {
        const diff = aDate.getTime() - bDate.getTime();
        return sortConfig.direction === 'asc' ? diff : -diff;
      }
      if (aValid) return -1;
      if (bValid) return 1;
      return a.title.localeCompare(b.title, 'pt-BR');
    }

    const aVal = sortConfig.key === 'project'
      ? (projectMap.get(a.project_id) || '')
      : (a[sortConfig.key] || '');
    const bVal = sortConfig.key === 'project'
      ? (projectMap.get(b.project_id) || '')
      : (b[sortConfig.key] || '');
    const comparison = String(aVal).localeCompare(String(bVal), 'pt-BR');
    return sortConfig.direction === 'asc' ? comparison : -comparison;
  });

  const hasActiveFilters = Object.values(filters).some(v => v.trim() !== '');
  const renderSortIndicator = (key: typeof sortConfig.key) =>
    sortConfig.key === key ? (sortConfig.direction === 'asc' ? ' ↑' : ' ↓') : '';

  return (
    <div className="elevated space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">Todas as Atividades</h2>
          <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
            {sortedTasks.length === totalCount
              ? `${totalCount} ${totalCount === 1 ? 'atividade' : 'atividades'}`
              : `${sortedTasks.length} de ${totalCount} atividades`}
          </p>
        </div>
        <button onClick={() => onOpenModal(null)} className="btn-primary text-xs self-start sm:self-auto whitespace-nowrap">
          <Plus className="w-3 h-3" />
          Nova Tarefa
        </button>
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div className="sm:col-span-2 lg:col-span-2">
          <FormField
            label="Buscar"
            id="saas-tasks-search"
            type="text"
            value={filters.search}
            onChange={(v: string) => setFilters(prev => ({ ...prev, search: v }))}
            placeholder="Título, observação, projeto..."
            leftIcon={<Search className="w-4 h-4" strokeWidth={1.75} />}
          />
        </div>
        <FormField
          label="Projeto"
          id="saas-tasks-filter-project"
          type="select"
          value={filters.projectId}
          onChange={(v: string) => setFilters(prev => ({ ...prev, projectId: v }))}
          options={[{ value: '', label: 'Todos' }, ...projects.map(p => ({ value: p.id, label: p.name }))]}
        />
        <FormField
          label="Categoria"
          id="saas-tasks-filter-category"
          type="select"
          value={filters.category}
          onChange={(v: string) => setFilters(prev => ({ ...prev, category: v }))}
          options={[{ value: '', label: 'Todas' }, ...TASK_CATEGORIES.map(c => ({ value: c, label: c }))]}
        />
        <FormField
          label="Prioridade"
          id="saas-tasks-filter-priority"
          type="select"
          value={filters.priority}
          onChange={(v: string) => setFilters(prev => ({ ...prev, priority: v }))}
          options={[{ value: '', label: 'Todas' }, ...TASK_PRIORITIES.map(p => ({ value: p, label: p }))]}
        />
        <div className="flex gap-2 items-end">
          <div className="flex-1 min-w-0">
            <FormField
              label="Status"
              id="saas-tasks-filter-status"
              type="select"
              value={filters.isDone}
              onChange={(v: string) => setFilters(prev => ({ ...prev, isDone: v }))}
              options={[
                { value: '', label: 'Todos' },
                { value: 'false', label: 'Pendentes' },
                { value: 'true', label: 'Concluídas' },
              ]}
            />
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => setFilters({ search: '', projectId: '', category: '', priority: '', isDone: '' })}
              className="btn-secondary min-h-[44px] whitespace-nowrap"
              title="Limpar filtros"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-zinc-800">
              <th className="table-header w-8"></th>
              <th className="table-header cursor-pointer hover:text-zinc-300" onClick={() => handleSort('title')}>
                Atividade{renderSortIndicator('title')}
              </th>
              <th className="table-header hidden md:table-cell cursor-pointer hover:text-zinc-300" onClick={() => handleSort('project')}>
                Projeto{renderSortIndicator('project')}
              </th>
              <th className="table-header hidden lg:table-cell cursor-pointer hover:text-zinc-300" onClick={() => handleSort('category')}>
                Categoria{renderSortIndicator('category')}
              </th>
              <th className="table-header hidden lg:table-cell cursor-pointer hover:text-zinc-300" onClick={() => handleSort('priority')}>
                Prioridade{renderSortIndicator('priority')}
              </th>
              <th className="table-header cursor-pointer hover:text-zinc-300 whitespace-nowrap" onClick={() => handleSort('due_date')}>
                Vencimento{renderSortIndicator('due_date')}
              </th>
              <th className="table-header w-24">Ações</th>
            </tr>
          </thead>
          <tbody>
            {sortedTasks.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-zinc-500 text-sm">
                  {hasActiveFilters ? 'Nenhuma atividade encontrada para os filtros aplicados' : 'Nenhuma atividade cadastrada'}
                </td>
              </tr>
            ) : (
              sortedTasks.map(task => {
                const parsedDate = task.due_date ? parseISO(task.due_date) : null;
                const formattedDate = parsedDate && isValid(parsedDate)
                  ? format(parsedDate, 'dd/MM/yyyy', { locale: ptBR })
                  : 'Sem data';

                return (
                  <tr key={task.id} className="hover:bg-zinc-800/50 transition-colors border-b border-zinc-800/40 last:border-b-0">
                    <td className="table-cell">
                      <input
                        type="checkbox"
                        checked={task.is_done}
                        onChange={() => onUpdate(task.id, { is_done: !task.is_done })}
                        className="w-4 h-4 rounded border-zinc-700 text-zinc-100 focus:ring-zinc-500 bg-zinc-900"
                        aria-label={task.is_done ? 'Marcar como pendente' : 'Marcar como concluída'}
                      />
                    </td>
                    <td className="table-cell font-medium">
                      <span className={task.is_done ? 'line-through text-zinc-500' : 'text-zinc-100'}>
                        {task.title}
                      </span>
                      {task.notes && <p className="text-xs text-zinc-500 font-normal line-clamp-1 mt-0.5">{task.notes}</p>}
                    </td>
                    <td className="table-cell hidden md:table-cell text-zinc-400 text-sm">
                      {projectMap.get(task.project_id) || '-'}
                    </td>
                    <td className="table-cell hidden lg:table-cell">
                      <Badge>{task.category}</Badge>
                    </td>
                    <td className="table-cell hidden lg:table-cell">
                      <Badge>{task.priority}</Badge>
                    </td>
                    <td className="table-cell text-sm tabular-nums text-zinc-400 whitespace-nowrap">
                      {formattedDate}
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
          <FormField
            label="Título"
            value={quickTitle}
            onChange={(v: string) => setQuickTitle(v)}
            placeholder="Título da tarefa..."
            className="flex-1 min-w-[200px]"
          />
          <FormField
            label="Projeto"
            type="select"
            value={quickProject}
            onChange={(v: string) => setQuickProject(v)}
            options={[{ value: '', label: 'Projeto' }, ...projects.map(p => ({ value: p.id, label: p.name }))]}
            className="w-40"
          />
          <FormField
            label="Categoria"
            type="select"
            value={quickCategory}
            onChange={(v: string) => setQuickCategory(v as any)}
            options={TASK_CATEGORIES.map(c => ({ value: c, label: c }))}
            className="w-32"
          />
          <FormField
            label="Prioridade"
            type="select"
            value={quickPriority}
            onChange={(v: string) => setQuickPriority(v as any)}
            options={TASK_PRIORITIES.map(p => ({ value: p, label: p }))}
            className="w-28"
          />
          <button type="submit" className="btn-primary whitespace-nowrap">
            <Plus className="w-3 h-3" />
            Adicionar
          </button>
        </div>
      </form>

      {/* Filters */}
      <div className="elevated p-4">
        <div className="flex flex-wrap gap-3">
          <FormField
            label="Projeto"
            type="select"
            value={filters.projectId}
            onChange={(v: string) => setFilters({ ...filters, projectId: v })}
            options={[{ value: '', label: 'Todos' }, ...projects.map(p => ({ value: p.id, label: p.name }))]}
          />
          <FormField
            label="Categoria"
            type="select"
            value={filters.category}
            onChange={(v: string) => setFilters({ ...filters, category: v })}
            options={[{ value: '', label: 'Todas' }, ...TASK_CATEGORIES.map(c => ({ value: c, label: c }))]}
          />
          <FormField
            label="Prioridade"
            type="select"
            value={filters.priority}
            onChange={(v: string) => setFilters({ ...filters, priority: v })}
            options={[{ value: '', label: 'Todas' }, ...TASK_PRIORITIES.map(p => ({ value: p, label: p }))]}
          />
          <FormField
            label="Status"
            type="select"
            value={filters.isDone}
            onChange={(v: string) => setFilters({ ...filters, isDone: v })}
            options={[{ value: '', label: 'Todos' }, { value: 'true', label: 'Concluídas' }, { value: 'false', label: 'Pendentes' }]}
          />
          {Object.values(filters).some(v => v) && (
            <button onClick={() => setFilters({ search: '', projectId: '', category: '', priority: '', isDone: '' })} className="btn-secondary self-end">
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