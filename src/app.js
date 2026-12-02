import { loadCourseContent } from './contentLoader.js';
import { DataStore } from './services/dataStore.js';
import { ShellEngine } from './terminal/shellEngine.js';
import { sfx } from './audio/sfx.js';
import {
  renderAuthView,
  renderDashboardView,
  renderModuleView,
  renderLessonView,
  renderTeacherView,
} from './ui/views.js';

const store = new DataStore();
const appRoot = document.getElementById('app-root');

const state = {
  isDemo: store.isDemoMode(),
  user: null,
  modules: [],
  progress: [],
  moduleLocks: {},
  helpMode: 'full',
  teacherData: null,
  teacherFilter: '',
  view: 'auth', // 'auth' | 'dashboard' | 'module' | 'lesson' | 'teacher'
  authMode: 'login',
  authError: '',
  authNotice: '',
  activeModuleId: null,
  activeLessonId: null,
  activePageIndex: 0,
  quizAnswers: {},
  classifyAnswers: {},
  lessonFeedback: null,
  showTeacherSolution: false,
  showStudentHint: false,
  showStudentSolution: false,
  shell: null,
  shellLines: [],
  shellPrompt: '$',
  shellHistoryIdx: -1,
  terminalChecks: [],
};

async function init() {
  setupHardwareControls();
  try {
    state.modules = await loadCourseContent();
    state.user = await store.restoreSession();
    if (state.user) {
      await hydrateUserSession();
      state.view = state.user.role === 'teacher' ? 'teacher' : 'dashboard';
    } else {
      state.view = 'auth';
    }
  } catch (err) {
    state.authError = `Error iniciando la plataforma: ${err.message}`;
    state.view = 'auth';
  }
  render();
}

async function hydrateUserSession() {
  state.progress = await store.loadUserProgress(state.user.id);
  state.moduleLocks = await store.loadModuleLocks(state.modules);
  state.helpMode = await store.loadHelpMode();
  if (state.user.role === 'teacher') {
    state.teacherData = await store.loadTeacherDashboard();
  }
}

function setupHardwareControls() {
  const gridBtn = document.getElementById('btn-toggle-grid');
  const sfxBtn = document.getElementById('btn-toggle-sfx');

  gridBtn?.addEventListener('click', () => {
    document.body.classList.toggle('lcd-grid-on');
    const on = document.body.classList.contains('lcd-grid-on');
    gridBtn.textContent = `GRID: ${on ? 'ON' : 'OFF'}`;
    sfx.blip();
  });

  sfxBtn?.addEventListener('click', () => {
    sfx.enabled = !sfx.enabled;
    sfxBtn.textContent = `SFX: ${sfx.enabled ? 'ON' : 'OFF'}`;
    if (sfx.enabled) sfx.blip();
  });

  document.getElementById('hw-select')?.addEventListener('click', () => {
    if (!state.user) return;
    sfx.blip();
    state.view = 'dashboard';
    render();
  });

  document.getElementById('hw-start')?.addEventListener('click', async () => {
    if (!state.user) return;
    sfx.blip();
    if (state.user.role === 'teacher') {
      state.teacherData = await store.loadTeacherDashboard();
      state.view = 'teacher';
    } else {
      state.view = 'dashboard';
    }
    render();
  });

  document.getElementById('hw-btn-b')?.addEventListener('click', () => {
    goBack();
  });

  document.getElementById('hw-btn-a')?.addEventListener('click', () => {
    if (state.view === 'lesson') {
      nextTheoryPage();
    }
  });

  document.querySelectorAll('.dpad-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-key');
      if (state.view === 'lesson') {
        if (key === 'ArrowLeft') prevTheoryPage();
        if (key === 'ArrowRight') nextTheoryPage();
      }
    });
  });

  window.addEventListener('keydown', (ev) => {
    if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'SELECT') {
      return;
    }
    if (state.view === 'lesson') {
      if (ev.key === 'ArrowLeft') prevTheoryPage();
      if (ev.key === 'ArrowRight') nextTheoryPage();
      if (ev.key === 'Escape') goBack();
    }
  });
}

function goBack() {
  if (!state.user) return;
  sfx.blip();
  if (state.view === 'lesson') {
    state.view = 'module';
  } else if (state.view === 'module' || state.view === 'teacher') {
    state.view = 'dashboard';
  }
  render();
}

function prevTheoryPage() {
  if (state.activePageIndex > 0) {
    state.activePageIndex -= 1;
    sfx.blip();
    render();
  }
}

function nextTheoryPage() {
  const mod = state.modules.find((m) => m.id === state.activeModuleId);
  const lesson = mod?.lessons?.find((l) => l.id === state.activeLessonId);
  const maxIdx = Math.max(0, (lesson?.pages?.length || 1) - 1);
  if (state.activePageIndex < maxIdx) {
    state.activePageIndex += 1;
    sfx.blip();
    render();
  }
}

function openLesson(moduleId, lessonId) {
  const mod = state.modules.find((m) => m.id === moduleId);
  const lesson = mod?.lessons?.find((l) => l.id === lessonId);
  if (!lesson) return;

  state.activeModuleId = moduleId;
  state.activeLessonId = lessonId;
  state.activePageIndex = 0;
  state.quizAnswers = {};
  state.classifyAnswers = {};
  state.lessonFeedback = null;
  state.showTeacherSolution = false;
  state.showStudentHint = false;
  state.showStudentSolution = false;

  if (lesson.type === 'terminal') {
    initTerminalForLesson(lesson);
  } else {
    state.shell = null;
  }

  state.view = 'lesson';
  sfx.confirm();
  render();
}

function initTerminalForLesson(lesson) {
  const ch = lesson.challenge || {};
  state.shell = new ShellEngine({
    profile: ch.profile || 'ubuntu',
    initialFiles: ch.initialFiles || {},
  });
  state.shellPrompt = state.shell.getPrompt();
  state.shellLines = [
    `[${(ch.profile || 'ubuntu').toUpperCase()} LAB INICIADO] Escribe 'help' para ver los comandos disponibles.`,
  ];
  state.shellHistoryIdx = -1;
  state.terminalChecks = state.shell.evaluateChecks(ch.checks || []);
}

function render() {
  if (!state.user || state.view === 'auth') {
    appRoot.innerHTML = renderAuthView(state);
    bindAuthEvents();
    return;
  }

  if (state.view === 'teacher' && state.user.role === 'teacher') {
    appRoot.innerHTML = renderTeacherView(state);
    bindCommonHudEvents();
    bindTeacherEvents();
    return;
  }

  if (state.view === 'module') {
    appRoot.innerHTML = renderModuleView(state);
    bindCommonHudEvents();
    bindModuleEvents();
    return;
  }

  if (state.view === 'lesson') {
    appRoot.innerHTML = renderLessonView(state);
    bindCommonHudEvents();
    bindLessonEvents();
    return;
  }

  appRoot.innerHTML = renderDashboardView(state);
  bindCommonHudEvents();
  bindDashboardEvents();
}

function bindCommonHudEvents() {
  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    sfx.blip();
    await store.signOut();
    state.user = null;
    state.progress = [];
    state.teacherData = null;
    state.view = 'auth';
    render();
  });

  document.getElementById('btn-reset-demo')?.addEventListener('click', async () => {
    store.resetDemo();
    state.user = null;
    state.view = 'auth';
    state.authNotice = 'Datos de demostración reiniciados.';
    sfx.confirm();
    render();
  });

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = btn.getAttribute('data-nav');
      sfx.blip();
      if (target === 'teacher' && state.user.role === 'teacher') {
        state.teacherData = await store.loadTeacherDashboard();
      }
      state.view = target;
      render();
    });
  });
}

function bindAuthEvents() {
  document.getElementById('btn-toggle-auth-mode')?.addEventListener('click', () => {
    sfx.blip();
    state.authMode = state.authMode === 'login' ? 'register' : 'login';
    state.authError = '';
    state.authNotice = '';
    render();
  });

  document.getElementById('btn-demo-student')?.addEventListener('click', async () => {
    state.user = await store.signInDemo('student');
    await hydrateUserSession();
    state.view = 'dashboard';
    sfx.victory();
    render();
  });

  document.getElementById('btn-demo-teacher')?.addEventListener('click', async () => {
    state.user = await store.signInDemo('teacher');
    await hydrateUserSession();
    state.view = 'teacher';
    sfx.victory();
    render();
  });

  document.getElementById('auth-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    state.authError = '';
    state.authNotice = '';
    const email = document.getElementById('auth-email')?.value || '';
    const pass = document.getElementById('auth-pass')?.value || '';
    const name = document.getElementById('auth-name')?.value || '';

    try {
      if (state.authMode === 'register') {
        const res = await store.signUp(email, pass, name);
        if (res.needsConfirmation) {
          state.authNotice =
            'Cuenta creada. Revisa tu correo para confirmar el registro y luego inicia sesión.';
          state.authMode = 'login';
          sfx.confirm();
          render();
          return;
        }
        state.user = res.profile;
      } else {
        state.user = await store.signIn(email, pass);
      }
      await hydrateUserSession();
      state.view = state.user.role === 'teacher' ? 'teacher' : 'dashboard';
      sfx.victory();
      render();
    } catch (err) {
      sfx.error();
      state.authError = err.message;
      render();
    }
  });
}

function bindDashboardEvents() {
  document.querySelectorAll('[data-open-module]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeModuleId = btn.getAttribute('data-open-module');
      state.view = 'module';
      sfx.confirm();
      render();
    });
  });
}

function bindModuleEvents() {
  document.querySelectorAll('[data-open-lesson]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openLesson(state.activeModuleId, btn.getAttribute('data-open-lesson'));
    });
  });
}

function bindLessonEvents() {
  document.querySelectorAll('[data-open-module]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeModuleId = btn.getAttribute('data-open-module');
      state.view = 'module';
      sfx.blip();
      render();
    });
  });

  document.getElementById('btn-prev-page')?.addEventListener('click', prevTheoryPage);
  document.getElementById('btn-next-page')?.addEventListener('click', nextTheoryPage);

  document.getElementById('btn-toggle-solution')?.addEventListener('click', () => {
    state.showTeacherSolution = !state.showTeacherSolution;
    sfx.blip();
    render();
  });

  const mod = state.modules.find((m) => m.id === state.activeModuleId);
  const lesson = mod?.lessons?.find((l) => l.id === state.activeLessonId);
  if (!lesson) return;

  // QUIZ
  document.querySelectorAll('[data-quiz-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qIdx = Number(btn.getAttribute('data-quiz-q'));
      const oIdx = Number(btn.getAttribute('data-quiz-opt'));
      state.quizAnswers[qIdx] = oIdx;
      sfx.blip();
      render();
    });
  });

  document.getElementById('quiz-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const questions = lesson.challenge?.questions || [];
    const unanswered = questions.some((_, idx) => state.quizAnswers[idx] === undefined);
    if (unanswered) {
      sfx.error();
      state.lessonFeedback = { ok: false, message: 'Responde todas las preguntas antes de comprobar.' };
      render();
      return;
    }
    const wrong = [];
    questions.forEach((q, idx) => {
      if (state.quizAnswers[idx] !== q.answerIndex) {
        wrong.push(`Pregunta ${idx + 1}: ${q.explanation || 'Revisa la teoría.'}`);
      }
    });
    if (wrong.length > 0) {
      sfx.error();
      state.lessonFeedback = { ok: false, message: wrong.join(' | ') };
      render();
      return;
    }
    await completeCurrentLesson(lesson);
  });

  // CLASSIFY
  document.querySelectorAll('[data-classify-idx]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const idx = Number(sel.getAttribute('data-classify-idx'));
      state.classifyAnswers[idx] = sel.value;
    });
  });

  document.getElementById('classify-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const items = lesson.challenge?.items || [];
    const errors = [];
    items.forEach((item, idx) => {
      if (state.classifyAnswers[idx] !== item.category) {
        errors.push(item.label);
      }
    });
    if (errors.length > 0) {
      sfx.error();
      state.lessonFeedback = {
        ok: false,
        message: `Revisa la clasificación de: ${errors.join(', ')}.`,
      };
      render();
      return;
    }
    await completeCurrentLesson(lesson);
  });

  // TERMINAL LAB
  if (lesson.type === 'terminal') {
    const outEl = document.getElementById('terminal-output');
    const inputEl = document.getElementById('terminal-input');
    if (outEl) {
      outEl.textContent = state.shellLines.join('\n');
      outEl.scrollTop = outEl.scrollHeight;
    }

    document.getElementById('btn-reset-terminal')?.addEventListener('click', () => {
      initTerminalForLesson(lesson);
      state.lessonFeedback = null;
      sfx.blip();
      render();
    });

    document.getElementById('btn-toggle-hint')?.addEventListener('click', () => {
      state.showStudentHint = !state.showStudentHint;
      if (!state.showStudentHint) {
        state.showStudentSolution = false;
      }
      sfx.blip();
      render();
    });

    document.getElementById('btn-toggle-student-solution')?.addEventListener('click', () => {
      state.showStudentSolution = !state.showStudentSolution;
      sfx.blip();
      render();
    });

    document.getElementById('btn-verify-terminal')?.addEventListener('click', async () => {
      state.terminalChecks = state.shell.evaluateChecks(lesson.challenge?.checks || []);
      const allOk =
        state.terminalChecks.length > 0 && state.terminalChecks.every((c) => c.passed);
      if (!allOk) {
        sfx.error();
        state.lessonFeedback = {
          ok: false,
          message: 'Aún faltan objetivos por completar en la terminal.',
        };
        render();
        return;
      }
      await completeCurrentLesson(lesson);
    });

    inputEl?.focus();
    inputEl?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        const cmd = inputEl.value;
        const promptBefore = state.shell.getPrompt();
        const res = state.shell.execute(cmd);
        if (res.clear) {
          state.shellLines = [];
        } else {
          state.shellLines.push(`${promptBefore} ${cmd}`);
          if (res.output) state.shellLines.push(res.output);
        }
        state.shellPrompt = state.shell.getPrompt();
        state.shellHistoryIdx = state.shell.history.length;
        state.terminalChecks = state.shell.evaluateChecks(lesson.challenge?.checks || []);
        inputEl.value = '';
        sfx.blip();
        render();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (state.shell.history.length > 0) {
          state.shellHistoryIdx = Math.max(0, state.shellHistoryIdx - 1);
          inputEl.value = state.shell.history[state.shellHistoryIdx] || '';
        }
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (state.shellHistoryIdx < state.shell.history.length - 1) {
          state.shellHistoryIdx += 1;
          inputEl.value = state.shell.history[state.shellHistoryIdx] || '';
        } else {
          state.shellHistoryIdx = state.shell.history.length;
          inputEl.value = '';
        }
      }
    });
  }
}

async function completeCurrentLesson(lesson) {
  try {
    const res = await store.markLessonCompleted(
      state.user,
      state.activeModuleId,
      lesson.id,
      lesson.xp || 50,
      100
    );
    state.progress = await store.loadUserProgress(state.user.id);
    sfx.victory();
    state.lessonFeedback = {
      ok: true,
      message:
        res.gainedXp > 0
          ? `¡MISIÓN COMPLETADA! Has ganado +${res.gainedXp} XP (Total: ${res.newXp} XP).`
          : '¡MISIÓN SUPERADA! Ya tenías esta lección completada.',
    };
    render();
  } catch (err) {
    sfx.error();
    state.lessonFeedback = {
      ok: false,
      message: `Error guardando el progreso: ${err.message}`,
    };
    render();
  }
}

function bindTeacherEvents() {
  document.getElementById('teacher-search')?.addEventListener('input', (ev) => {
    state.teacherFilter = ev.target.value;
    render();
    const el = document.getElementById('teacher-search');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  });

  document.getElementById('btn-refresh-teacher')?.addEventListener('click', async () => {
    sfx.blip();
    state.teacherData = await store.loadTeacherDashboard();
    state.moduleLocks = await store.loadModuleLocks(state.modules);
    state.helpMode = await store.loadHelpMode();
    render();
  });

  document.querySelectorAll('[data-set-helpmode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mode = btn.getAttribute('data-set-helpmode');
      await store.setHelpMode(state.user.id, mode);
      state.helpMode = await store.loadHelpMode();
      sfx.confirm();
      render();
    });
  });

  document.querySelectorAll('[data-toggle-lock]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const modId = btn.getAttribute('data-toggle-lock');
      const nextState = btn.getAttribute('data-next-state') === 'true';
      await store.setModuleUnlocked(state.user.id, modId, nextState);
      state.moduleLocks = await store.loadModuleLocks(state.modules);
      sfx.confirm();
      render();
    });
  });

  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    const students = state.teacherData?.students || [];
    const allProgress = state.teacherData?.progress || [];
    const totalLessons = state.modules.reduce((acc, m) => acc + (m.lessons?.length || 0), 0);

    const rows = [['Nombre', 'Email', 'Completadas', 'Total', 'Porcentaje', 'XP']];
    for (const st of students) {
      const done = allProgress.filter((p) => p.user_id === st.id && p.completed).length;
      const pct = totalLessons ? Math.round((done / totalLessons) * 100) : 0;
      rows.push([
        `"${st.full_name.replace(/"/g, '""')}"`,
        st.email,
        done,
        totalLessons,
        `${pct}%`,
        st.xp || 0,
      ]);
    }
    const csv = rows.map((r) => r.join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `progreso-dam1-sistemas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    sfx.confirm();
  });
}

init();
