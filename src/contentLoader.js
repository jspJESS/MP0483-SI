/**
 * Carga declarativa de módulos y lecciones desde `content/modules.json`.
 */
export async function loadCourseContent() {
  const indexRes = await fetch('./content/modules.json', { cache: 'no-store' });
  if (!indexRes.ok) {
    throw new Error('No se pudo cargar content/modules.json');
  }
  const indexData = await indexRes.json();
  const modulePaths = indexData.modules || [];

  const modules = await Promise.all(
    modulePaths.map(async (path) => {
      const res = await fetch(path, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`No se pudo cargar el módulo: ${path}`);
      }
      return res.json();
    })
  );

  modules.sort((a, b) => (a.order || 0) - (b.order || 0));
  return modules;
}
