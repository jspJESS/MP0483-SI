# Guía para añadir nuevos temas y cartuchos

Todo el temario vive separado del código dentro de la carpeta `content/`.

## 1. Registrar un nuevo módulo
Abre `content/modules.json` y añade la ruta del nuevo archivo JSON en el array `modules`:

```json
{
  "course": "CFGS DAM1 - Sistemas Informáticos",
  "modules": [
    "./content/modules/01-hardware-software-firmware.json",
    "./content/modules/02-sistemas-operativos.json",
    "./content/modules/03-redes-locales.json"
  ]
}
```

## 2. Estructura de un archivo de módulo (`content/modules/XX-nombre.json`)

```json
{
  "id": "03-redes-locales",
  "order": 3,
  "cartridgeCode": "DMG-SI-03",
  "title": "Redes Locales y TCP/IP",
  "subtitle": "Modelo OSI, direccionamiento IPv4, máscaras de subred y diagnóstico.",
  "defaultUnlocked": false,
  "indexTopics": [
    "3.1 Modelo OSI y pila TCP/IP",
    "3.2 Direccionamiento IPv4 y subredes",
    "3.3 Práctica Final Evaluable: Diagnóstico de red"
  ],
  "lessons": [ ... ]
}
```

- `defaultUnlocked`: pon `false` si quieres que aparezca bloqueado por defecto hasta que lo abras desde tu **Panel Docente**.
- `indexTopics`: lista ordenada que se muestra como **Índice de Contenidos del Cartucho** al entrar en el módulo.

## 3. Tipos de lecciones soportados (`type`)

Cada elemento de `lessons[]` tiene `id`, `title`, `type`, `xp`, `pages[]` (tarjetas de teoría con `title`, `paragraphs`, `bullets`, `diagram` y `tip` opcionales) y `challenge`.
Si añades `"isFinalPractice": true`, la lección se destacará como **Práctica Final Evaluable** del cartucho y aparecerá en la columna **Prácticas Finales** del Panel Docente.

### A) `type: "quiz"`
```json
"challenge": {
  "questions": [
    {
      "question": "Texto de la pregunta",
      "options": ["Opción A", "Opción B", "Opción C"],
      "answerIndex": 1,
      "explanation": "Por qué la B es correcta"
    }
  ],
  "solutionHint": "Texto que solo ve la profesora al pulsar Ver Solución."
}
```

### B) `type: "classify"`
```json
"challenge": {
  "instruction": "Clasifica cada elemento:",
  "categories": ["Capa 2", "Capa 3"],
  "items": [
    { "label": "Dirección MAC", "category": "Capa 2" },
    { "label": "Dirección IP", "category": "Capa 3" }
  ],
  "solutionHint": "..."
}
```

### C) `type: "terminal"` (Ubuntu o Kali)
```json
"challenge": {
  "profile": "ubuntu",
  "prompt": "Instrucción clara de lo que debe hacer el alumno en la terminal.",
  "initialFiles": {
    "/home/alumno/nota.txt": { "content": "hola\n", "perms": "644" }
  },
  "checks": [
    { "type": "dirExists", "path": "/home/alumno/redes", "label": "Crea /home/alumno/redes" },
    { "type": "fileExists", "path": "/home/alumno/redes/ip.txt", "label": "Crea ip.txt" },
    { "type": "fileContains", "path": "/home/alumno/redes/ip.txt", "text": "192.168", "label": "Contiene la IP" },
    { "type": "filePerms", "path": "/home/alumno/nota.txt", "perms": "750", "label": "Permisos 750" },
    { "type": "processKilled", "pid": 1337, "label": "Proceso 1337 detenido" },
    { "type": "commandRegex", "pattern": "ping\\s+.*192\\.168\\.56\\.10", "label": "Ejecutó ping al servidor" }
  ],
  "hint": "Pista progresiva para el alumno (1er nivel).",
  "solutionHint": "Comandos exactos para resolverlo (2º nivel / docente)."
}
```

> **Consejo:** Cuando quieras añadir un tema nuevo (por ejemplo, *Sistemas de Numeración*, *Particiones y RAID*, *Redes TCP/IP*, *Docker* o *Active Directory*), solo tienes que pasarme los apuntes o el guion del tema y te generaré directamente el archivo `.json` listo para añadir a `content/modules/`.
