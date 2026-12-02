/**
 * Capa de persistencia unificada:
 * - Si config.js incluye SUPABASE_URL y SUPABASE_ANON_KEY, usa Supabase Auth + PostgreSQL.
 * - Si están vacías, activa automáticamente el MODO DEMO LOCAL con localStorage.
 */

const DEMO_STORAGE_KEY = 'dam1_sistemas_quest_demo_v1';

function createInitialDemoState() {
  return {
    currentUserId: null,
    profiles: [
      {
        id: 'demo-teacher-1',
        email: 'profesora@dam1.local',
        full_name: 'Profesora DAM1',
        role: 'teacher',
        group_name: 'DAM1',
        xp: 0,
      },
      {
        id: 'demo-student-1',
        email: 'lucia@dam1.local',
        full_name: 'Lucía Martín (Demo)',
        role: 'student',
        group_name: 'DAM1',
        xp: 100,
      },
      {
        id: 'demo-student-2',
        email: 'carlos@dam1.local',
        full_name: 'Carlos Ruiz (Demo)',
        role: 'student',
        group_name: 'DAM1',
        xp: 220,
      },
      {
        id: 'demo-student-3',
        email: 'nerea@dam1.local',
        full_name: 'Nerea Gómez (Demo)',
        role: 'student',
        group_name: 'DAM1',
        xp: 50,
      },
    ],
    progress: [
      {
        user_id: 'demo-student-1',
        module_id: '01-hw-sw-fw',
        lesson_id: '1-1-von-neumann',
        completed: true,
        score: 100,
        attempts: 1,
        completed_at: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        user_id: 'demo-student-2',
        module_id: '01-hw-sw-fw',
        lesson_id: '1-1-von-neumann',
        completed: true,
        score: 100,
        attempts: 1,
        completed_at: new Date(Date.now() - 172800000).toISOString(),
      },
      {
        user_id: 'demo-student-2',
        module_id: '01-hw-sw-fw',
        lesson_id: '1-2-hw-sw-fw',
        completed: true,
        score: 100,
        attempts: 2,
        completed_at: new Date(Date.now() - 72000000).toISOString(),
      },
      {
        user_id: 'demo-student-2',
        module_id: '02-sistemas-operativos',
        lesson_id: '2-1-intro-so',
        completed: true,
        score: 100,
        attempts: 1,
        completed_at: new Date(Date.now() - 36000000).toISOString(),
      },
      {
        user_id: 'demo-student-3',
        module_id: '01-hw-sw-fw',
        lesson_id: '1-1-von-neumann',
        completed: true,
        score: 80,
        attempts: 2,
        completed_at: new Date(Date.now() - 40000000).toISOString(),
      },
    ],
    moduleLocks: {},
    helpMode: 'full', // 'full' | 'hints' | 'off'
  };
}

export class DataStore {
  constructor() {
    const cfg = window.APP_CONFIG || {};
    this.hasSupabaseConfig = Boolean(
      cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase
    );
    this.supabase = this.hasSupabaseConfig
      ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
      : null;
  }

  isDemoMode() {
    return !this.hasSupabaseConfig;
  }

  _readDemo() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (!raw) {
        const init = createInitialDemoState();
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(init));
        return init;
      }
      return JSON.parse(raw);
    } catch {
      return createInitialDemoState();
    }
  }

  _writeDemo(state) {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  }

  resetDemo() {
    const init = createInitialDemoState();
    this._writeDemo(init);
    return init;
  }

  async restoreSession() {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      if (!state.currentUserId) return null;
      return state.profiles.find((p) => p.id === state.currentUserId) || null;
    }

    const { data, error } = await this.supabase.auth.getSession();
    if (error || !data?.session?.user) return null;
    return this._fetchSupabaseProfile(data.session.user.id);
  }

  async _fetchSupabaseProfile(userId) {
    const { data, error } = await this.supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async signInDemo(role) {
    const state = this._readDemo();
    const targetId = role === 'teacher' ? 'demo-teacher-1' : 'demo-student-1';
    state.currentUserId = targetId;
    this._writeDemo(state);
    return state.profiles.find((p) => p.id === targetId);
  }

  async signIn(email, password) {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      const found = state.profiles.find(
        (p) => p.email.toLowerCase() === email.trim().toLowerCase()
      );
      if (!found) {
        throw new Error('Usuario demo no encontrado. Usa los botones de acceso rápido.');
      }
      state.currentUserId = found.id;
      this._writeDemo(state);
      return found;
    }

    const { data, error } = await this.supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw new Error(error.message);
    return this._fetchSupabaseProfile(data.user.id);
  }

  async signUp(email, password, fullName) {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      const id = 'demo-student-' + Date.now();
      const profile = {
        id,
        email: email.trim(),
        full_name: fullName.trim() || 'Alumno DAM1',
        role: 'student',
        group_name: 'DAM1',
        xp: 0,
      };
      state.profiles.push(profile);
      state.currentUserId = id;
      this._writeDemo(state);
      return { profile, needsConfirmation: false };
    }

    const { data, error } = await this.supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
      },
    });
    if (error) throw new Error(error.message);

    // Si Supabase pide confirmar email, data.session será null
    if (!data.session) {
      return { profile: null, needsConfirmation: true };
    }
    const profile = await this._fetchSupabaseProfile(data.user.id);
    return { profile, needsConfirmation: false };
  }

  async signOut() {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      state.currentUserId = null;
      this._writeDemo(state);
      return;
    }
    await this.supabase.auth.signOut();
  }

  async loadUserProgress(userId) {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      return state.progress.filter((r) => r.user_id === userId);
    }

    const { data, error } = await this.supabase
      .from('lesson_progress')
      .select('*')
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async loadModuleLocks(modules) {
    const defaults = {};
    for (const m of modules) {
      defaults[m.id] = m.defaultUnlocked !== false;
    }

    if (this.isDemoMode()) {
      const state = this._readDemo();
      return { ...defaults, ...state.moduleLocks };
    }

    const { data, error } = await this.supabase
      .from('module_settings')
      .select('module_id, is_unlocked');
    if (error) return defaults;

    const merged = { ...defaults };
    for (const row of data || []) {
      merged[row.module_id] = row.is_unlocked;
    }
    return merged;
  }

  async markLessonCompleted(user, moduleId, lessonId, xpReward = 50, score = 100) {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      const existing = state.progress.find(
        (r) => r.user_id === user.id && r.module_id === moduleId && r.lesson_id === lessonId
      );
      let gainedXp = 0;
      if (existing) {
        existing.attempts += 1;
        existing.score = Math.max(existing.score, score);
        if (!existing.completed) {
          existing.completed = true;
          gainedXp = xpReward;
        }
        existing.completed_at = new Date().toISOString();
      } else {
        state.progress.push({
          user_id: user.id,
          module_id: moduleId,
          lesson_id: lessonId,
          completed: true,
          score,
          attempts: 1,
          completed_at: new Date().toISOString(),
        });
        gainedXp = xpReward;
      }

      const prof = state.profiles.find((p) => p.id === user.id);
      if (prof && gainedXp > 0) {
        prof.xp += gainedXp;
        user.xp = prof.xp;
      }
      this._writeDemo(state);
      return { gainedXp, newXp: user.xp };
    }

    // Comprobar si ya estaba completada para no duplicar XP
    const { data: existingRows } = await this.supabase
      .from('lesson_progress')
      .select('id, completed, attempts, score')
      .eq('user_id', user.id)
      .eq('module_id', moduleId)
      .eq('lesson_id', lessonId);

    const existing = existingRows?.[0];
    const alreadyDone = Boolean(existing?.completed);

    const { error: upsertErr } = await this.supabase
      .from('lesson_progress')
      .upsert(
        {
          user_id: user.id,
          module_id: moduleId,
          lesson_id: lessonId,
          completed: true,
          score: existing ? Math.max(existing.score, score) : score,
          attempts: existing ? existing.attempts + 1 : 1,
          completed_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,module_id,lesson_id' }
      );
    if (upsertErr) throw new Error(upsertErr.message);

    let gainedXp = 0;
    if (!alreadyDone) {
      gainedXp = xpReward;
      const newXp = (user.xp || 0) + xpReward;
      const { error: xpErr } = await this.supabase
        .from('profiles')
        .update({ xp: newXp, updated_at: new Date().toISOString() })
        .eq('id', user.id);
      if (xpErr) throw new Error(xpErr.message);
      user.xp = newXp;
    }

    return { gainedXp, newXp: user.xp };
  }

  async setModuleUnlocked(teacherId, moduleId, isUnlocked) {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      state.moduleLocks[moduleId] = isUnlocked;
      this._writeDemo(state);
      return;
    }

    const { error } = await this.supabase.from('module_settings').upsert(
      {
        module_id: moduleId,
        is_unlocked: isUnlocked,
        updated_at: new Date().toISOString(),
        updated_by: teacherId,
      },
      { onConflict: 'module_id' }
    );
    if (error) throw new Error(error.message);
  }

  async loadHelpMode() {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      return state.helpMode || 'full';
    }
    const { data, error } = await this.supabase
      .from('course_settings')
      .select('value')
      .eq('key', 'lab_help_mode')
      .maybeSingle();
    if (error || !data?.value) return 'full';
    return data.value;
  }

  async setHelpMode(teacherId, mode) {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      state.helpMode = mode;
      this._writeDemo(state);
      return;
    }
    const { error } = await this.supabase.from('course_settings').upsert(
      {
        key: 'lab_help_mode',
        value: mode,
        updated_at: new Date().toISOString(),
        updated_by: teacherId,
      },
      { onConflict: 'key' }
    );
    if (error) throw new Error(error.message);
  }

  async loadTeacherDashboard() {
    if (this.isDemoMode()) {
      const state = this._readDemo();
      return {
        students: state.profiles.filter((p) => p.role === 'student'),
        progress: state.progress,
      };
    }

    const [{ data: students, error: sErr }, { data: progress, error: pErr }] =
      await Promise.all([
        this.supabase
          .from('profiles')
          .select('*')
          .eq('role', 'student')
          .order('full_name', { ascending: true }),
        this.supabase.from('lesson_progress').select('*'),
      ]);

    if (sErr) throw new Error(sErr.message);
    if (pErr) throw new Error(pErr.message);

    return {
      students: students || [],
      progress: progress || [],
    };
  }
}
