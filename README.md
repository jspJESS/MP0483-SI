# DAM1 Sistemas Quest — Edición Game Boy Pocket (Gris Ámbar)

Plataforma educativa interactiva para el módulo de **Sistemas Informáticos (CFGS DAM1)** con estética retro *Game Boy Pocket* en paleta **Gris Ámbar**, diseñada para alojarse gratis en **GitHub Pages** y guardar el progreso de los alumnos en **Supabase** (capa gratuita).

---

## Características principales

- **Dos perfiles diferenciados:**
  - **Alumno:** Mapa de cartuchos (módulos), clases paso a paso con diagramas, retos autocorregibles (quiz, clasificación y terminal virtual), puntos XP, niveles y registro de progreso.
  - **Profesora:** Panel docente con vista de toda la clase, porcentaje de avance por alumno, exportación a `.csv`, control de bloqueo/desbloqueo de módulos y botón de *Solucionario Docente* dentro de cada lección para proyectar en clase.
- **Simulador de Terminal Ubuntu y Kali Linux integrado:**
  - Sistema de archivos virtual POSIX en memoria (`pwd`, `ls -la`, `cd`, `mkdir`, `cat`, `chmod`, `grep`, `ip a`, `ping`, `nmap`, redirecciones `>` / `>>`, tuberías `| grep`).
  - Checklist de objetivos en tiempo real y corrección automática.
- **Arquitectura cero-compilación (Zero-Build):**
  - HTML5 + CSS + ES Modules nativos. No requiere Node.js ni pasos de compilación para funcionar en GitHub Pages, ni se rompe con dependencias obsoletas en cursos futuros.
- **Modo Demo Local automático:**
  - Si `config.js` aún no tiene tus claves de Supabase, la plataforma arranca en **Modo Demo Local** (`localStorage`) para que puedas probar al instante ambos perfiles.

---

## Despliegue gratuito paso a paso (GitHub Pages + Supabase)

### Paso 1: Subir el proyecto a tu GitHub
1. Crea un repositorio nuevo en GitHub (por ejemplo `dam1-sistemas-quest`), público o privado (GitHub Pages funciona gratis en repositorios públicos; en planes gratuitos suele requerir repo público).
2. Sube el contenido de esta carpeta a la rama `main`:
   ```bash
   git init
   git add .
   git commit -m "Plataforma DAM1 Sistemas Quest v1"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/dam1-sistemas-quest.git
   git push -u origin main
   ```
3. En GitHub ve a **Settings → Pages → Build and deployment**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)` → Pulsa **Save**.
4. En ~1 minuto tendrás tu URL pública: `https://TU-USUARIO.github.io/dam1-sistemas-quest/`.

### Paso 2: Configurar Supabase (Gratis para toda la clase)
1. Entra en [supabase.com](https://supabase.com) y crea un proyecto gratuito (región EU West si estás en España).
2. Ve a **SQL Editor → New Query**, copia todo el contenido de [`supabase/schema.sql`](./supabase/schema.sql) y pulsa **Run**.
3. Ve a **Project Settings → API** y copia:
   - `Project URL`
   - `anon` `public` key
4. Pega ambos valores en [`config.js`](./config.js) y haz `git commit` + `git push`.
5. *(Opcional recomendado para clase)*: En Supabase **Authentication → Providers → Email**, puedes desactivar *"Confirm email"* si quieres que los alumnos entren en 5 segundos durante la clase sin esperar correos de verificación.

### Paso 3: Darte perfil de Profesora
1. Entra en tu web desplegada y regístrate como un usuario normal con tu correo de profesora.
2. En el **SQL Editor** de Supabase ejecuta (cambiando el email por el tuyo):
   ```sql
   update public.profiles set role = 'teacher' where email = 'tu-email@centro.es';
   ```
3. Cierra sesión en la web y vuelve a entrar: ya tendrás acceso al **Panel Docente**.

---

## Cómo reiniciar para un nuevo curso escolar (2027/28, etc.)

1. *(Opcional)* Crea una etiqueta o rama en GitHub para guardar el histórico (`git tag curso-2026-2027`).
2. En el **SQL Editor** de Supabase ejecuta:
   ```sql
   delete from public.lesson_progress;
   update public.profiles set xp = 0 where role = 'student';
   ```
   ¡Listo! El temario y la plataforma quedan intactos para el nuevo alumnado.

---

## Añadir nuevos temas

Consulta [`docs/CREAR_TEMAS.md`](./docs/CREAR_TEMAS.md) para ver la estructura JSON exacta de los cartuchos y lecciones.
