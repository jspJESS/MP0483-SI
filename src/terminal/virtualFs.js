/**
 * Sistema de archivos virtual POSIX en memoria para los laboratorios Ubuntu y Kali.
 */
export class VirtualFS {
  constructor(profile = 'ubuntu', customFiles = {}) {
    this.profile = profile;
    this.user = profile === 'kali' ? 'root' : 'alumno';
    this.home = profile === 'kali' ? '/root' : '/home/alumno';
    this.cwd = this.home;

    this.root = this._createBaseTree(profile);
    this._applyCustomFiles(customFiles);
  }

  _dir(perms = '755', owner = 'root', children = {}) {
    return { type: 'dir', perms, owner, group: owner, children };
  }

  _file(content = '', perms = '644', owner = 'root') {
    return { type: 'file', perms, owner, group: owner, content };
  }

  _createBaseTree(profile) {
    const userHome =
      profile === 'kali'
        ? {}
        : {
            alumno: this._dir('755', 'alumno', {
              Documentos: this._dir('755', 'alumno', {
                'apuntes.txt': this._file(
                  'CFGS DAM1 - Sistemas Informaticos\nTema: Administracion basica en Linux\n',
                  '644',
                  'alumno'
                ),
              }),
              Descargas: this._dir('755', 'alumno', {}),
              'bienvenida.txt': this._file(
                'Bienvenido al laboratorio Ubuntu DAM1.\nUsa "ls -la" y "pwd" para orientarte.\n',
                '644',
                'alumno'
              ),
            }),
          };

    const rootHome =
      profile === 'kali'
        ? {
            'objetivos.txt': this._file(
              'RED DE LABORATORIO SEGURA (USO EDUCATIVO):\n192.168.56.10 -> Servidor Web DAM1\n192.168.56.20 -> Base de Datos DAM1\n192.168.56.1  -> Gateway / Router\n',
              '640',
              'root'
            ),
            wordlists: this._dir('755', 'root', {
              'comunes.txt': this._file('admin\ndam1\nsistemas\n123456\n', '644', 'root'),
            }),
          }
        : {};

    return this._dir('755', 'root', {
      bin: this._dir('755', 'root', {
        bash: this._file('[binario ELF simulado]', '755', 'root'),
        ls: this._file('[binario ELF simulado]', '755', 'root'),
        cat: this._file('[binario ELF simulado]', '755', 'root'),
      }),
      etc: this._dir('755', 'root', {
        hostname: this._file(profile === 'kali' ? 'kali-lab\n' : 'dam1-ubuntu\n', '644', 'root'),
        'os-release': this._file(
          profile === 'kali'
            ? 'PRETTY_NAME="Kali GNU/Linux Rolling (DAM1 Lab)"\nID=kali\n'
            : 'PRETTY_NAME="Ubuntu 24.04 LTS (DAM1 Lab)"\nID=ubuntu\n',
          '644',
          'root'
        ),
        passwd: this._file(
          'root:x:0:0:root:/root:/bin/bash\nalumno:x:1000:1000:Alumno DAM1:/home/alumno:/bin/bash\n',
          '644',
          'root'
        ),
      }),
      home: this._dir('755', 'root', userHome),
      root: this._dir('700', 'root', rootHome),
      tmp: this._dir('777', 'root', {}),
      var: this._dir('755', 'root', {
        log: this._dir('755', 'root', {
          'syslog': this._file(
            'Dec 02 09:00:01 dam1 kernel: Linux boot completed\nDec 02 09:01:12 dam1 sshd[412]: Server listening on 0.0.0.0 port 22\n',
            '640',
            'root'
          ),
          'auth.log': this._file(
            'Dec 02 09:05:44 dam1 sshd[519]: Failed password for invalid user admin from 192.168.56.99\nDec 02 09:06:10 dam1 sudo: alumno : TTY=pts/0 ; COMMAND=/usr/bin/apt update\n',
            '640',
            'root'
          ),
        }),
      }),
    });
  }

  _applyCustomFiles(customFiles) {
    for (const [rawPath, spec] of Object.entries(customFiles || {})) {
      if (spec && spec.type === 'dir') {
        this.mkdirp(rawPath, spec.perms || '755');
      } else {
        const content = typeof spec === 'string' ? spec : spec?.content || '';
        const perms = typeof spec === 'object' ? spec?.perms || '644' : '644';
        this.writeFile(rawPath, content, perms);
      }
    }
  }

  resolvePath(inputPath = '') {
    if (!inputPath || inputPath === '~') return this.home;
    let p = inputPath;
    if (p.startsWith('~/')) {
      p = `${this.home}/${p.slice(2)}`;
    } else if (!p.startsWith('/')) {
      p = `${this.cwd}/${p}`;
    }
    const parts = p.split('/');
    const stack = [];
    for (const part of parts) {
      if (!part || part === '.') continue;
      if (part === '..') {
        stack.pop();
      } else {
        stack.push(part);
      }
    }
    return '/' + stack.join('/');
  }

  getNode(rawPath) {
    const abs = this.resolvePath(rawPath);
    if (abs === '/') return this.root;
    const parts = abs.slice(1).split('/');
    let curr = this.root;
    for (const part of parts) {
      if (!curr || curr.type !== 'dir' || !curr.children[part]) {
        return null;
      }
      curr = curr.children[part];
    }
    return curr;
  }

  _getParentAndName(rawPath) {
    const abs = this.resolvePath(rawPath);
    if (abs === '/') return { parent: null, name: '', abs };
    const idx = abs.lastIndexOf('/');
    const parentPath = idx === 0 ? '/' : abs.slice(0, idx);
    const name = abs.slice(idx + 1);
    return { parent: this.getNode(parentPath), name, abs, parentPath };
  }

  mkdirp(rawPath, perms = '755') {
    const abs = this.resolvePath(rawPath);
    if (abs === '/') return { ok: true };
    const parts = abs.slice(1).split('/');
    let curr = this.root;
    for (const part of parts) {
      if (!curr.children[part]) {
        curr.children[part] = this._dir(perms, this.user, {});
      } else if (curr.children[part].type !== 'dir') {
        return { ok: false, error: `mkdir: no se puede crear el directorio '${rawPath}': Ya existe un archivo` };
      }
      curr = curr.children[part];
    }
    return { ok: true };
  }

  mkdir(rawPath) {
    const { parent, name } = this._getParentAndName(rawPath);
    if (!parent || parent.type !== 'dir') {
      return { ok: false, error: `mkdir: no se puede crear '${rawPath}': No existe el directorio padre` };
    }
    if (parent.children[name]) {
      return { ok: false, error: `mkdir: no se puede crear el directorio '${rawPath}': El archivo ya existe` };
    }
    parent.children[name] = this._dir('755', this.user, {});
    return { ok: true };
  }

  writeFile(rawPath, content = '', perms = '644', append = false) {
    const abs = this.resolvePath(rawPath);
    const idx = abs.lastIndexOf('/');
    const parentPath = idx <= 0 ? '/' : abs.slice(0, idx);
    const name = abs.slice(idx + 1);
    if (!name) return { ok: false, error: 'Ruta de archivo inválida' };
    this.mkdirp(parentPath);
    const parent = this.getNode(parentPath);
    if (!parent || parent.type !== 'dir') {
      return { ok: false, error: `No existe el directorio '${parentPath}'` };
    }
    const existing = parent.children[name];
    if (existing && existing.type === 'dir') {
      return { ok: false, error: `'${rawPath}' es un directorio` };
    }
    if (existing && append) {
      existing.content += content;
    } else if (existing) {
      existing.content = content;
    } else {
      parent.children[name] = this._file(content, perms, this.user);
    }
    return { ok: true };
  }

  remove(rawPath, recursive = false) {
    const { parent, name, abs } = this._getParentAndName(rawPath);
    if (abs === '/') return { ok: false, error: 'rm: operación denegada sobre /' };
    if (!parent || !parent.children[name]) {
      return { ok: false, error: `rm: no se puede borrar '${rawPath}': No existe el archivo o el directorio` };
    }
    const target = parent.children[name];
    if (target.type === 'dir' && !recursive) {
      return { ok: false, error: `rm: no se puede borrar '${rawPath}': Es un directorio (usa -r)` };
    }
    delete parent.children[name];
    return { ok: true };
  }

  cloneNode(node) {
    if (node.type === 'file') {
      return { ...node };
    }
    const children = {};
    for (const [k, v] of Object.entries(node.children)) {
      children[k] = this.cloneNode(v);
    }
    return { ...node, children };
  }

  formatPermsString(node) {
    const typeChar = node.type === 'dir' ? 'd' : '-';
    const octal = String(node.perms || '644').padStart(3, '0').slice(-3);
    const map = ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'];
    return (
      typeChar +
      octal
        .split('')
        .map((d) => map[Number(d)] || '---')
        .join('')
    );
  }
}
