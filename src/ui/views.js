export function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getLevelInfo(xp = 0) {
  const level = Math.floor(xp / 150) + 1;
  const titles = [
    'Aprendiz BIOS',
    'Técnico Hardware',
    'Operador Shell',
    'Admin Ubuntu',
    'Analista Kali',
    'Arquitecto DAM1',
  ];
  const title = titles[Math.min(level - 1, titles.length - 1)];
  const currentLevelXp = xp % 150;
  return { level, title, currentLevelXp, nextLevelXp: 150 };
}

export function renderDemoBanner(isDemo) {
  if (!isDemo) return '';
  return `
    <div class="demo-banner">
      <span><strong>MODO DEMO LOCAL:</strong> Supabase aún no configurado en <code>config.js</code> (datos guardados en tu navegador).</span>
      <button class="gb-btn gb-btn-sm" id="btn-reset-demo" type="button">REINICIAR DEMO</button>
    </div>
  `;
}

export function renderHud(state) {
  const { user, view, isDemo } = state;
  const lvl = getLevelInfo(user.xp || 0);
  const isTeacher = user.role === 'teacher';

  return `
    ${renderDemoBanner(isDemo)}
    <div class="hud-bar">
      <div class="hud-left">
        <span class="pixel-badge ${isTeacher ? 'is-teacher' : ''}">
          ${isTeacher ? 'PERFIL PROFESORA' : `LVL ${lvl.level} · ${esc(lvl.title)}`}
        </span>
        <strong>${esc(user.full_name)}</strong>
        ${!isTeacher ? `<span class="pixel-badge">${user.xp || 0} XP</span>` : ''}
      </div>
      <div class="hud-right">
        <button class="gb-btn gb-btn-sm ${view === 'dashboard' ? 'gb-btn-primary' : ''}" data-nav="dashboard" type="button">
          MAPA CARTUCHOS
        </button>
        ${
          isTeacher
            ? `<button class="gb-btn gb-btn-sm ${view === 'teacher' ? 'gb-btn-primary' : ''}" data-nav="teacher" type="button">
                PANEL DOCENTE
              </button>`
            : ''
        }
        <button class="gb-btn gb-btn-sm" id="btn-logout" type="button">SALIR</button>
      </div>
    </div>
  `;
}

export function renderAuthView(state) {
  const { isDemo, authError, authNotice, authMode } = state;
  const isRegister = authMode === 'register';

  return `
    ${renderDemoBanner(isDemo)}
    <div class="gb-box" style="text-align:center;">
      <p class="pixel-title">DAM1 SISTEMAS QUEST</p>
      <p class="pixel-sub">PLATAFORMA RETRO DE SISTEMAS INFORMÁTICOS · CFGS DAM1</p>
    </div>

    ${authError ? `<div class="feedback-banner err" style="margin-bottom:12px;">${esc(authError)}</div>` : ''}
    ${authNotice ? `<div class="feedback-banner ok" style="margin-bottom:12px;">${esc(authNotice)}</div>` : ''}

    <div class="auth-grid">
      <div class="gb-box">
        <h2 class="pixel-title" style="font-size:12px;">
          ${isRegister ? 'CREAR CUENTA ALUMNO' : 'INICIAR PARTIDA'}
        </h2>
        <form id="auth-form">
          ${
            isRegister
              ? `
            <div style="margin-bottom:10px;">
              <label for="auth-name"><strong>Nombre y Apellidos</strong></label>
              <input id="auth-name" class="gb-input" type="text" required placeholder="Ej. Lucía Martín" />
            </div>
          `
              : ''
          }
          <div style="margin-bottom:10px;">
            <label for="auth-email"><strong>Correo Electrónico</strong></label>
            <input id="auth-email" class="gb-input" type="email" required placeholder="alumno@centro.es" />
          </div>
          <div style="margin-bottom:12px;">
            <label for="auth-pass"><strong>Contraseña</strong></label>
            <input id="auth-pass" class="gb-input" type="password" required minlength="6" placeholder="Mínimo 6 caracteres" />
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="gb-btn gb-btn-primary" type="submit">
              ${isRegister ? 'REGISTRARME' : 'ENTRAR (START)'}
            </button>
            <button class="gb-btn" id="btn-toggle-auth-mode" type="button">
              ${isRegister ? 'YA TENGO CUENTA' : 'SOY ALUMNO NUEVO'}
            </button>
          </div>
        </form>
      </div>

      <div class="gb-box">
        <h2 class="pixel-title" style="font-size:12px;">MODO PRUEBA RÁPIDA</h2>
        <p style="font-size:13px; line-height:1.5; margin-top:0;">
          ${
            isDemo
              ? 'Pulsa uno de los dos perfiles para probar inmediatamente la experiencia de alumno o el panel de profesora:'
              : 'Supabase está conectado. Inicia sesión con tu correo de alumno o profesora.'
          }
        </p>
        ${
          isDemo
            ? `
          <div style="display:flex; flex-direction:column; gap:10px; margin-top:12px;">
            <button class="gb-btn gb-btn-primary" id="btn-demo-student" type="button">
              ENTRAR COMO ALUMNO (LUCÍA)
            </button>
            <button class="gb-btn" id="btn-demo-teacher" type="button">
              ENTRAR COMO PROFESORA (PANEL DOCENTE)
            </button>
          </div>
          <p style="font-size:12px; color:var(--gb-dark); margin-top:12px;">
            Cuando despliegues con Supabase, configura <code>config.js</code> y ejecuta <code>supabase/schema.sql</code>.
          </p>
        `
            : `
          <div class="callout-tip">
            <strong>¿Eres la profesora?</strong><br/>
            Regístrate normalmente con tu correo y luego asigna tu rol <code>teacher</code> en Supabase tal como indica <code>supabase/schema.sql</code>.
          </div>
        `
        }
      </div>
    </div>
  `;
}

export function renderDashboardView(state) {
  const { modules, progress, moduleLocks, user } = state;
  const isTeacher = user.role === 'teacher';
  const completedSet = new Set(
    progress.filter((p) => p.completed).map((p) => `${p.module_id}::${p.lesson_id}`)
  );

  const totalLessons = modules.reduce((acc, m) => acc + (m.lessons?.length || 0), 0);
  const doneTotal = modules.reduce(
    (acc, m) =>
      acc + (m.lessons || []).filter((l) => completedSet.has(`${m.id}::${l.id}`)).length,
    0
  );
  const totalPct = totalLessons ? Math.round((doneTotal / totalLessons) * 100) : 0;

  return `
    ${renderHud(state)}

    <div class="gb-box">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
        <div>
          <h1 class="pixel-title" style="margin-bottom:4px;">CARTUCHOS DEL CURSO</h1>
          <p class="pixel-sub">PROGRESO GLOBAL: ${doneTotal} / ${totalLessons} MISIONES (${totalPct}%)</p>
        </div>
        ${
          isTeacher
            ? `<span class="pixel-badge is-teacher">VISTA DOCENTE: TODOS DESBLOQUEADOS PARA TI</span>`
            : ''
        }
      </div>
      <div class="xp-bar-wrap" aria-label="Progreso total del curso">
        <div class="xp-bar-fill" style="width:${totalPct}%;"></div>
      </div>
    </div>

    <div class="cartridge-grid">
      ${modules
        .map((mod) => {
          const lessons = mod.lessons || [];
          const doneCount = lessons.filter((l) =>
            completedSet.has(`${mod.id}::${l.id}`)
          ).length;
          const pct = lessons.length ? Math.round((doneCount / lessons.length) * 100) : 0;
          const unlocked = moduleLocks[mod.id] !== false;
          const canEnter = unlocked || isTeacher;

          return `
            <article class="cartridge-card ${!unlocked ? 'is-locked' : ''}">
              <div>
                <div class="cartridge-grip" aria-hidden="true"></div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px;">
                  <span class="pixel-badge">${esc(mod.cartridgeCode || 'DMG-SI')}</span>
                  ${
                    !unlocked
                      ? `<span class="pixel-badge is-locked">BLOQUEADO POR PROFE</span>`
                      : pct === 100
                      ? `<span class="pixel-badge is-done">COMPLETADO ★</span>`
                      : `<span class="pixel-badge">${doneCount}/${lessons.length} LISTO</span>`
                  }
                </div>
                <h2 class="pixel-title" style="font-size:12px;">${esc(mod.title)}</h2>
                <p style="font-size:13px; line-height:1.45; margin:0 0 12px 0;">
                  ${esc(mod.subtitle)}
                </p>
              </div>
              <div>
                <div class="xp-bar-wrap" style="margin-bottom:10px;">
                  <div class="xp-bar-fill" style="width:${pct}%;"></div>
                </div>
                <button
                  class="gb-btn ${canEnter ? 'gb-btn-primary' : ''}"
                  style="width:100%;"
                  data-open-module="${esc(mod.id)}"
                  ${canEnter ? '' : 'disabled'}
                  type="button"
                >
                  ${canEnter ? 'INSERTAR CARTUCHO ▶' : 'CARTUCHO BLOQUEADO'}
                </button>
              </div>
            </article>
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderModuleView(state) {
  const { modules, activeModuleId, progress, user } = state;
  const mod = modules.find((m) => m.id === activeModuleId);
  if (!mod) return renderDashboardView(state);

  const completedSet = new Set(
    progress.filter((p) => p.completed).map((p) => `${p.module_id}::${p.lesson_id}`)
  );

  const typeLabel = {
    quiz: 'TEORÍA + QUIZ',
    classify: 'TEORÍA + RETO',
    terminal: 'LAB TERMINAL',
  };

  const indexItems =
    mod.indexTopics && mod.indexTopics.length
      ? mod.indexTopics
      : (mod.lessons || []).map((l) => l.title);

  return `
    ${renderHud(state)}

    <div class="gb-box">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <span class="pixel-badge">${esc(mod.cartridgeCode)}</span>
          <h1 class="pixel-title" style="margin-top:8px;">${esc(mod.title)}</h1>
          <p style="font-size:13px; margin:0;">${esc(mod.subtitle)}</p>
        </div>
        <button class="gb-btn" data-nav="dashboard" type="button">◀ VOLVER AL MAPA</button>
      </div>
    </div>

    <div class="gb-box">
      <h2 class="pixel-title" style="font-size:11px; margin-bottom:8px;">ÍNDICE DE CONTENIDOS DEL CARTUCHO</h2>
      <ol class="index-list">
        ${indexItems.map((topic) => `<li>${esc(topic)}</li>`).join('')}
      </ol>
    </div>

    <div class="gb-box">
      <h2 class="pixel-title" style="font-size:11px; margin-bottom:12px;">MISIONES DEL CARTUCHO</h2>
      <div class="lesson-list">
        ${(mod.lessons || [])
          .map((lesson, idx) => {
            const done = completedSet.has(`${mod.id}::${lesson.id}`);
            const isFinal = Boolean(lesson.isFinalPractice);
            return `
              <div class="lesson-row ${done ? 'is-completed' : ''} ${isFinal ? 'is-final' : ''}">
                <div>
                  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
                    <span class="pixel-badge ${done ? 'is-done' : isFinal ? 'is-final' : ''}">
                      ${done ? '✓ COMPLETADA' : isFinal ? '★ PRÁCTICA FINAL' : `MISIÓN ${idx + 1}`}
                    </span>
                    <span class="pixel-badge">${esc(typeLabel[lesson.type] || 'LECCIÓN')}</span>
                    ${
                      lesson.challenge?.profile
                        ? `<span class="pixel-badge">${esc(lesson.challenge.profile.toUpperCase())}</span>`
                        : ''
                    }
                    <span class="pixel-badge">+${lesson.xp || 50} XP</span>
                  </div>
                  <strong>${esc(lesson.title)}</strong>
                </div>
                <button
                  class="gb-btn gb-btn-primary gb-btn-sm"
                  data-open-lesson="${esc(lesson.id)}"
                  type="button"
                >
                  ${done ? 'REPASAR' : user.role === 'teacher' ? 'PREVISUALIZAR' : isFinal ? 'EVALUAR ▶' : 'JUGAR ▶'}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderLessonView(state) {
  const {
    modules,
    activeModuleId,
    activeLessonId,
    activePageIndex,
    progress,
    user,
    lessonFeedback,
    showTeacherSolution,
    terminalChecks,
  } = state;

  const mod = modules.find((m) => m.id === activeModuleId);
  const lesson = mod?.lessons?.find((l) => l.id === activeLessonId);
  if (!mod || !lesson) return renderModuleView(state);

  const pages = lesson.pages || [];
  const safePageIdx = Math.max(0, Math.min(activePageIndex, Math.max(0, pages.length - 1)));
  const page = pages[safePageIdx];
  const isCompleted = progress.some(
    (p) => p.module_id === mod.id && p.lesson_id === lesson.id && p.completed
  );
  const isTeacher = user.role === 'teacher';

  return `
    ${renderHud(state)}

    <div class="gb-box">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div>
          <span class="pixel-badge ${isCompleted ? 'is-done' : ''}">
            ${isCompleted ? '✓ COMPLETADA' : `RECOMPENSA +${lesson.xp || 50} XP`}
          </span>
          <h1 class="pixel-title" style="margin-top:8px; margin-bottom:2px;">${esc(lesson.title)}</h1>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${
            isTeacher
              ? `<button class="gb-btn gb-btn-sm" id="btn-toggle-solution" type="button">
                  ${showTeacherSolution ? 'OCULTAR SOLUCIÓN' : 'VER SOLUCIÓN DOCENTE'}
                </button>`
              : ''
          }
          <button class="gb-btn gb-btn-sm" data-open-module="${esc(mod.id)}" type="button">
            ◀ ÍNDICE TEMA
          </button>
        </div>
      </div>
    </div>

    <div class="lesson-layout">
      ${
        page
          ? `
        <section class="gb-box theory-card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <span class="pixel-badge">TEORÍA · PÁG ${safePageIdx + 1} / ${pages.length}</span>
            <div style="display:flex; gap:6px;">
              <button class="gb-btn gb-btn-sm" id="btn-prev-page" ${safePageIdx === 0 ? 'disabled' : ''} type="button">◀ ANT</button>
              <button class="gb-btn gb-btn-sm" id="btn-next-page" ${safePageIdx >= pages.length - 1 ? 'disabled' : ''} type="button">SIG ▶</button>
            </div>
          </div>
          <h3>${esc(page.title)}</h3>
          ${(page.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join('')}
          ${
            page.bullets?.length
              ? `<ul>${page.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
              : ''
          }
          ${page.diagram ? `<pre class="ascii-diagram">${esc(page.diagram)}</pre>` : ''}
          ${
            page.tip
              ? `<div class="callout-tip"><strong>TIP DAM1:</strong> ${esc(page.tip)}</div>`
              : ''
          }
        </section>
      `
          : ''
      }

      <section class="gb-box">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <span class="pixel-badge">RETO PARA COMPLETAR LA CLASE</span>
        </div>

        ${renderChallengeSection(lesson, state, terminalChecks)}

        ${
          lessonFeedback
            ? `<div class="feedback-banner ${lessonFeedback.ok ? 'ok' : 'err'}">${esc(lessonFeedback.message)}</div>`
            : ''
        }

        ${
          isTeacher && showTeacherSolution && lesson.challenge?.solutionHint
            ? `<div class="solution-box"><strong>SOLUCIONARIO DOCENTE:</strong><br/>${esc(lesson.challenge.solutionHint)}</div>`
            : ''
        }
      </section>
    </div>
  `;
}

function renderChallengeSection(lesson, state, terminalChecks) {
  const ch = lesson.challenge;
  if (!ch) return '<p>Esta lección no tiene reto configurado.</p>';

  if (lesson.type === 'quiz') {
    const questions = ch.questions || [];
    const answers = state.quizAnswers || {};
    return `
      <form id="quiz-form">
        ${questions
          .map(
            (q, qIdx) => `
          <div class="gb-box-flat">
            <p style="margin-top:0;"><strong>${qIdx + 1}. ${esc(q.question)}</strong></p>
            ${(q.options || [])
              .map(
                (opt, oIdx) => `
              <button
                type="button"
                class="quiz-option ${answers[qIdx] === oIdx ? 'is-selected' : ''}"
                data-quiz-q="${qIdx}"
                data-quiz-opt="${oIdx}"
              >
                ${answers[qIdx] === oIdx ? '▶ ' : '  '}${esc(opt)}
              </button>
            `
              )
              .join('')}
          </div>
        `
          )
          .join('')}
        <button class="gb-btn gb-btn-primary" type="submit">COMPROBAR RESPUESTAS</button>
      </form>
    `;
  }

  if (lesson.type === 'classify') {
    const categories = ch.categories || [];
    const items = ch.items || [];
    const selected = state.classifyAnswers || {};
    return `
      <form id="classify-form">
        <p style="margin-top:0;">${esc(ch.instruction || 'Clasifica cada elemento:')}</p>
        ${items
          .map(
            (item, idx) => `
          <div class="classify-row">
            <span><strong>${esc(item.label)}</strong></span>
            <select class="gb-select" data-classify-idx="${idx}" required>
              <option value="">-- Elige categoría --</option>
              ${categories
                .map(
                  (cat) =>
                    `<option value="${esc(cat)}" ${selected[idx] === cat ? 'selected' : ''}>${esc(cat)}</option>`
                )
                .join('')}
            </select>
          </div>
        `
          )
          .join('')}
        <button class="gb-btn gb-btn-primary" type="submit" style="margin-top:8px;">VALIDAR CLASIFICACIÓN</button>
      </form>
    `;
  }

  if (lesson.type === 'terminal') {
    const profileLabel = ch.profile === 'kali' ? 'KALI LINUX LAB (SEGURIDAD)' : 'UBUNTU 24.04 LAB';
    const checks = terminalChecks || [];
    const allOk = checks.length > 0 && checks.every((c) => c.passed);
    const helpMode = state.helpMode || 'full';
    const isTeacher = state.user?.role === 'teacher';
    const canSeeHints = isTeacher || helpMode === 'full' || helpMode === 'hints';
    const canSeeSolution = isTeacher || helpMode === 'full';

    return `
      <p style="margin-top:0;">${esc(ch.prompt)}</p>
      <div class="terminal-frame">
        <div class="terminal-topbar">
          <span>${esc(profileLabel)}</span>
          <button class="gb-btn gb-btn-sm" id="btn-reset-terminal" type="button">REINICIAR LAB</button>
        </div>
        <div class="terminal-output" id="terminal-output"></div>
        <div class="terminal-input-row">
          <span class="terminal-prompt" id="terminal-prompt">${esc(state.shellPrompt || '$')}</span>
          <input
            id="terminal-input"
            class="terminal-input"
            type="text"
            autocomplete="off"
            spellcheck="false"
            placeholder="Escribe un comando (ej. help, ls -la, pwd)..."
          />
        </div>
      </div>

      <div style="margin-top:12px;">
        <strong>OBJETIVOS DE LA MISIÓN:</strong>
        <ul class="mission-checklist">
          ${checks
            .map(
              (c) => `
            <li class="${c.passed ? 'done' : ''}">
              ${c.passed ? '[✓]' : '[ ]'} ${esc(c.label)}
            </li>
          `
            )
            .join('')}
        </ul>
      </div>

      <div style="margin-top:12px; display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <button class="gb-btn gb-btn-primary" id="btn-verify-terminal" type="button">
          ${allOk ? 'GUARDAR MISIÓN COMPLETADA ★' : 'VERIFICAR PROGRESO'}
        </button>
        ${
          canSeeHints && ch.hint
            ? `<button class="gb-btn" id="btn-toggle-hint" type="button">
                ${state.showStudentHint ? 'OCULTAR PISTA' : '? VER PISTA'}
              </button>`
            : ''
        }
        ${
          canSeeSolution && ch.solutionHint && (state.showStudentHint || !ch.hint)
            ? `<button class="gb-btn" id="btn-toggle-student-solution" type="button">
                ${state.showStudentSolution ? 'OCULTAR SOLUCIÓN' : 'VER SOLUCIÓN'}
              </button>`
            : ''
        }
        ${
          !isTeacher && helpMode === 'off'
            ? `<span class="pixel-badge is-locked">MODO EVALUACIÓN: AYUDA OCULTA</span>`
            : ''
        }
      </div>

      ${
        canSeeHints && state.showStudentHint && ch.hint
          ? `<div class="hint-box"><strong>PISTA:</strong> ${esc(ch.hint)}</div>`
          : ''
      }
      ${
        canSeeSolution && state.showStudentSolution && ch.solutionHint
          ? `<div class="solution-box"><strong>SOLUCIÓN DEL LABORATORIO:</strong><br/>${esc(ch.solutionHint)}</div>`
          : ''
      }
    `;
  }

  return '<p>Tipo de reto no reconocido.</p>';
}

export function renderTeacherView(state) {
  const { modules, moduleLocks, teacherData, teacherFilter } = state;
  const students = teacherData?.students || [];
  const allProgress = teacherData?.progress || [];
  const totalLessons = modules.reduce((acc, m) => acc + (m.lessons?.length || 0), 0);

  const filterNorm = (teacherFilter || '').trim().toLowerCase();
  const filteredStudents = students.filter(
    (s) =>
      !filterNorm ||
      s.full_name.toLowerCase().includes(filterNorm) ||
      s.email.toLowerCase().includes(filterNorm)
  );

  return `
    ${renderHud(state)}

    <div class="gb-box">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <h1 class="pixel-title" style="margin-bottom:4px;">PANEL DOCENTE · DAM1</h1>
          <p class="pixel-sub">CONTROL DE MÓDULOS Y SEGUIMIENTO DE ALUMNADO</p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="gb-btn gb-btn-sm" id="btn-refresh-teacher" type="button">ACTUALIZAR DATOS</button>
          <button class="gb-btn gb-btn-primary gb-btn-sm" id="btn-export-csv" type="button">EXPORTAR CSV</button>
        </div>
      </div>
    </div>

    <div class="gb-box">
      <h2 class="pixel-title" style="font-size:11px; margin-bottom:10px;">GESTIÓN DE CARTUCHOS (RITMO DE CLASE)</h2>
      <div class="lesson-list">
        ${modules
          .map((mod) => {
            const unlocked = moduleLocks[mod.id] !== false;
            return `
              <div class="lesson-row">
                <div>
                  <span class="pixel-badge">${esc(mod.cartridgeCode)}</span>
                  <strong style="margin-left:6px;">${esc(mod.title)}</strong>
                </div>
                <button
                  class="gb-btn gb-btn-sm ${unlocked ? 'gb-btn-primary' : ''}"
                  data-toggle-lock="${esc(mod.id)}"
                  data-next-state="${unlocked ? 'false' : 'true'}"
                  type="button"
                >
                  ${unlocked ? 'DESBLOQUEADO (PULSA PARA CERRAR)' : 'BLOQUEADO (PULSA PARA ABRIR)'}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>

    <div class="gb-box">
      <h2 class="pixel-title" style="font-size:11px; margin-bottom:8px;">AYUDA Y SOLUCIONES EN LABORATORIOS (ALUMNOS)</h2>
      <p style="font-size:13px; margin-top:0;">
        Controla si los alumnos pueden ver pistas o la solución en las prácticas de terminal (tú como profesora siempre ves el solucionario):
      </p>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button
          class="gb-btn gb-btn-sm ${state.helpMode === 'full' ? 'gb-btn-primary' : ''}"
          data-set-helpmode="full"
          type="button"
        >
          PISTA + SOLUCIÓN
        </button>
        <button
          class="gb-btn gb-btn-sm ${state.helpMode === 'hints' ? 'gb-btn-primary' : ''}"
          data-set-helpmode="hints"
          type="button"
        >
          SOLO PISTAS
        </button>
        <button
          class="gb-btn gb-btn-sm ${state.helpMode === 'off' ? 'gb-btn-primary' : ''}"
          data-set-helpmode="off"
          type="button"
        >
          OCULTA (MODO EXAMEN)
        </button>
      </div>
    </div>

    <div class="gb-box">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
        <h2 class="pixel-title" style="font-size:11px; margin:0;">
          PROGRESO DE ALUMNOS (${filteredStudents.length})
        </h2>
        <input
          id="teacher-search"
          class="gb-input"
          style="max-width:280px;"
          type="search"
          value="${esc(teacherFilter || '')}"
          placeholder="Buscar alumno o email..."
        />
      </div>

      <div class="gb-table-wrap">
        <table class="gb-table">
          <thead>
            <tr>
              <th>ALUMNO</th>
              <th>EMAIL</th>
              <th>COMPLETADAS</th>
              <th>PRÁCTICAS FINALES</th>
              <th>PROGRESO</th>
              <th>XP</th>
              <th>DETALLE POR TEMA</th>
            </tr>
          </thead>
          <tbody>
            ${
              filteredStudents.length === 0
                ? `<tr><td colspan="7">No hay alumnos registrados todavía.</td></tr>`
                : filteredStudents
                    .map((st) => {
                      const stDone = allProgress.filter(
                        (p) => p.user_id === st.id && p.completed
                      );
                      const pct = totalLessons
                        ? Math.round((stDone.length / totalLessons) * 100)
                        : 0;
                      const finalBadges = modules
                        .map((m) => {
                          const finals = (m.lessons || []).filter((l) => l.isFinalPractice);
                          if (!finals.length) return null;
                          const allFinalsDone = finals.every((fl) =>
                            stDone.some((p) => p.module_id === m.id && p.lesson_id === fl.id)
                          );
                          return `${m.cartridgeCode}: ${allFinalsDone ? '✓' : '—'}`;
                        })
                        .filter(Boolean)
                        .join(' | ');
                      const modBadges = modules
                        .map((m) => {
                          const totalM = m.lessons?.length || 0;
                          const doneM = stDone.filter((p) => p.module_id === m.id).length;
                          return `${m.cartridgeCode}: ${doneM}/${totalM}`;
                        })
                        .join(' | ');
                      return `
                        <tr>
                          <td><strong>${esc(st.full_name)}</strong></td>
                          <td>${esc(st.email)}</td>
                          <td>${stDone.length} / ${totalLessons}</td>
                          <td><code>${esc(finalBadges || '—')}</code></td>
                          <td><strong>${pct}%</strong></td>
                          <td>${st.xp || 0} XP</td>
                          <td><code>${esc(modBadges)}</code></td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}
