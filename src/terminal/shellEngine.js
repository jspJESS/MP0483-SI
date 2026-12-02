import { VirtualFS } from './virtualFs.js';

/**
 * Intérprete de comandos Ubuntu / Kali con soporte de redirecciones,
 * tuberías básicas (| grep, | wc -l) y evaluación automática de misiones.
 */
export class ShellEngine {
  constructor(options = {}) {
    this.profile = options.profile || 'ubuntu';
    this.fs = new VirtualFS(this.profile, options.initialFiles || {});
    this.history = [];
    this.hostname = this.profile === 'kali' ? 'kali-lab' : 'dam1-ubuntu';
    this.processes = [
      { user: 'root', pid: 1, cpu: '0.0', mem: '0.2', cmd: '/sbin/init' },
      { user: 'root', pid: 412, cpu: '0.0', mem: '0.3', cmd: '/usr/sbin/sshd -D' },
      { user: this.fs.user, pid: 1024, cpu: '0.1', mem: '0.4', cmd: '-bash' },
      { user: this.fs.user, pid: 1337, cpu: '12.4', mem: '1.8', cmd: 'python3 proceso_test.py' },
    ];
  }

  getPrompt() {
    const shortCwd =
      this.fs.cwd === this.fs.home
        ? '~'
        : this.fs.cwd.startsWith(this.fs.home + '/')
        ? '~/' + this.fs.cwd.slice(this.fs.home.length + 1)
        : this.fs.cwd;
    const symbol = this.profile === 'kali' ? '#' : '$';
    return `${this.fs.user}@${this.hostname}:${shortCwd}${symbol}`;
  }

  _tokenize(line) {
    const tokens = [];
    let current = '';
    let quote = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === quote) {
          quote = null;
        } else {
          current += ch;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (/\s/.test(ch)) {
        if (current) {
          tokens.push(current);
          current = '';
        }
      } else {
        current += ch;
      }
    }
    if (current) tokens.push(current);
    return tokens;
  }

  execute(rawLine) {
    const trimmed = rawLine.trim();
    if (!trimmed) return { output: '', clear: false };
    this.history.push(trimmed);

    // Soportar encadenamiento simple con && o ;
    const subCommands = trimmed.split(/\s*(?:&&|;)\s*/).filter(Boolean);
    const outputs = [];
    let shouldClear = false;

    for (const sub of subCommands) {
      const res = this._executeSingleLine(sub);
      if (res.clear) shouldClear = true;
      if (res.output) outputs.push(res.output);
    }

    return {
      output: outputs.join('\n'),
      clear: shouldClear,
    };
  }

  _executeSingleLine(line) {
    // Redirección > o >>
    let redirectMode = null;
    let redirectFile = null;
    let cmdPart = line;

    const appendMatch = line.match(/^(.*?)\s*>>\s*(\S+)\s*$/);
    const writeMatch = !appendMatch && line.match(/^(.*?)\s*>\s*(\S+)\s*$/);
    if (appendMatch) {
      cmdPart = appendMatch[1];
      redirectFile = appendMatch[2];
      redirectMode = 'append';
    } else if (writeMatch) {
      cmdPart = writeMatch[1];
      redirectFile = writeMatch[2];
      redirectMode = 'write';
    }

    // Pipe simple (cmd | filter)
    const pipeParts = cmdPart.split('|').map((s) => s.trim());
    let result = this._runCommand(pipeParts[0]);
    if (result.clear) return result;

    for (let i = 1; i < pipeParts.length; i++) {
      result = this._applyPipe(result.output, pipeParts[i]);
    }

    if (redirectFile) {
      const wRes = this.fs.writeFile(
        redirectFile,
        result.output + (result.output.endsWith('\n') || !result.output ? '' : '\n'),
        '644',
        redirectMode === 'append'
      );
      if (!wRes.ok) {
        return { output: wRes.error, clear: false };
      }
      return { output: '', clear: false };
    }

    return result;
  }

  _applyPipe(inputText, pipeCmdStr) {
    const tokens = this._tokenize(pipeCmdStr);
    const cmd = tokens[0];
    const lines = inputText ? inputText.split('\n') : [];

    if (cmd === 'grep') {
      const pattern = tokens.slice(1).find((t) => !t.startsWith('-')) || '';
      const ignoreCase = tokens.includes('-i');
      const filtered = lines.filter((l) =>
        ignoreCase
          ? l.toLowerCase().includes(pattern.toLowerCase())
          : l.includes(pattern)
      );
      return { output: filtered.join('\n'), clear: false };
    }

    if (cmd === 'wc' && tokens.includes('-l')) {
      const nonEmpty = lines.filter((l) => l.length > 0).length;
      return { output: String(nonEmpty), clear: false };
    }

    if (cmd === 'head') {
      const nIdx = tokens.indexOf('-n');
      const count = nIdx !== -1 ? Number(tokens[nIdx + 1]) || 5 : 5;
      return { output: lines.slice(0, count).join('\n'), clear: false };
    }

    if (cmd === 'tail') {
      const nIdx = tokens.indexOf('-n');
      const count = nIdx !== -1 ? Number(tokens[nIdx + 1]) || 5 : 5;
      return { output: lines.slice(-count).join('\n'), clear: false };
    }

    return { output: `Pipe no soportado en lab: ${cmd}`, clear: false };
  }

  _expandVars(token) {
    return token
      .replace(/\$USER/g, this.fs.user)
      .replace(/\$HOME/g, this.fs.home)
      .replace(/\$PWD/g, this.fs.cwd);
  }

  _runCommand(cmdStr) {
    const rawTokens = this._tokenize(cmdStr);
    if (!rawTokens.length) return { output: '', clear: false };

    let tokens = rawTokens.map((t) => this._expandVars(t));
    if (tokens[0] === 'sudo') {
      tokens = tokens.slice(1);
      if (!tokens.length) return { output: 'uso: sudo <comando>', clear: false };
    }

    const cmd = tokens[0];
    const args = tokens.slice(1);

    switch (cmd) {
      case 'clear':
        return { output: '', clear: true };

      case 'help':
        return { output: this._helpText(), clear: false };

      case 'pwd':
        return { output: this.fs.cwd, clear: false };

      case 'whoami':
        return { output: this.fs.user, clear: false };

      case 'id':
        return {
          output:
            this.fs.user === 'root'
              ? 'uid=0(root) gid=0(root) groups=0(root)'
              : 'uid=1000(alumno) gid=1000(alumno) groups=1000(alumno),27(sudo)',
          clear: false,
        };

      case 'hostname':
        return { output: this.hostname, clear: false };

      case 'uname':
        return {
          output: args.includes('-a')
            ? `Linux ${this.hostname} 6.8.0-dam1-generic #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`
            : 'Linux',
          clear: false,
        };

      case 'date':
        return { output: new Date().toUTCString(), clear: false };

      case 'history':
        return {
          output: this.history.map((h, i) => `  ${i + 1}  ${h}`).join('\n'),
          clear: false,
        };

      case 'echo':
        return { output: args.join(' '), clear: false };

      case 'cd': {
        const target = args[0] || '~';
        const resolved = this.fs.resolvePath(target);
        const node = this.fs.getNode(resolved);
        if (!node) return { output: `bash: cd: ${target}: No existe el archivo o el directorio`, clear: false };
        if (node.type !== 'dir') return { output: `bash: cd: ${target}: No es un directorio`, clear: false };
        this.fs.cwd = resolved;
        return { output: '', clear: false };
      }

      case 'ls':
        return { output: this._cmdLs(args), clear: false };

      case 'mkdir':
        return { output: this._cmdMkdir(args), clear: false };

      case 'touch':
        return { output: this._cmdTouch(args), clear: false };

      case 'cat':
        return { output: this._cmdCat(args), clear: false };

      case 'rm':
        return { output: this._cmdRm(args), clear: false };

      case 'cp':
        return { output: this._cmdCp(args), clear: false };

      case 'mv':
        return { output: this._cmdMv(args), clear: false };

      case 'chmod':
        return { output: this._cmdChmod(args), clear: false };

      case 'chown':
        return { output: this._cmdChown(args), clear: false };

      case 'grep':
        return { output: this._cmdGrep(args), clear: false };

      case 'find':
        return { output: this._cmdFind(args), clear: false };

      case 'head':
      case 'tail':
      case 'wc':
      case 'stat':
        return { output: this._cmdFileInspect(cmd, args), clear: false };

      case 'ps': {
        const rows = ['USER       PID %CPU %MEM COMMAND'];
        for (const p of this.processes) {
          rows.push(
            `${p.user.padEnd(9)} ${String(p.pid).padStart(4)}  ${p.cpu.padStart(3)}  ${p.mem.padStart(3)} ${p.cmd}`
          );
        }
        rows.push(`${this.fs.user.padEnd(9)} 1490  0.0  0.1 ps ${args.join(' ')}`.trim());
        return { output: rows.join('\n'), clear: false };
      }

      case 'kill': {
        const pidArg = args.find((a) => /^\d+$/.test(a));
        if (!pidArg) return { output: 'kill: uso: kill [-9] <PID>', clear: false };
        const pid = Number(pidArg);
        if (pid === 1 || pid === 1024) {
          return { output: `kill: (${pid}) - Operación no permitida en el lab`, clear: false };
        }
        const idx = this.processes.findIndex((p) => p.pid === pid);
        if (idx === -1) return { output: `bash: kill: (${pid}) - No existe el proceso`, clear: false };
        this.processes.splice(idx, 1);
        return { output: '', clear: false };
      }

      case 'df':
        return {
          output: [
            'S.ficheros     Tamaño Usados  Disp Uso% Montado en',
            '/dev/nvme0n1p2    40G   12G   26G  32% /',
            'tmpfs            1,9G  1,2M  1,9G   1% /tmp',
          ].join('\n'),
          clear: false,
        };

      case 'free':
        return {
          output: [
            '               total        used        free      shared  buff/cache   available',
            'Mem:           3.8Gi       1.1Gi       1.9Gi        24Mi       812Mi       2.5Gi',
            'Swap:          2.0Gi          0B       2.0Gi',
          ].join('\n'),
          clear: false,
        };

      case 'ip':
      case 'ifconfig':
        return { output: this._cmdIp(), clear: false };

      case 'ping':
        return { output: this._cmdPing(args), clear: false };

      case 'ss':
      case 'netstat':
        return {
          output: [
            'Netid State  Local Address:Port   Peer Address:Port',
            'tcp   LISTEN 0.0.0.0:22           0.0.0.0:*          users:(("sshd",pid=412,fd=3))',
            'tcp   LISTEN 127.0.0.1:5432       0.0.0.0:*          users:(("postgres",pid=601,fd=4))',
          ].join('\n'),
          clear: false,
        };

      case 'nmap':
        return { output: this._cmdNmap(args), clear: false };

      case 'whois':
        return { output: this._cmdWhois(args), clear: false };

      case 'dig':
        return { output: this._cmdDig(args), clear: false };

      case 'curl':
        return { output: this._cmdCurl(args), clear: false };

      case 'apt':
      case 'apt-get':
        return {
          output: `Leyendo lista de paquetes... Hecho\n[Lab Simulado] Comando 'apt ${args.join(' ')}' ejecutado correctamente.`,
          clear: false,
        };

      default:
        return {
          output: `bash: ${cmd}: orden no encontrada (escribe 'help' para ver comandos disponibles)`,
          clear: false,
        };
    }
  }

  _helpText() {
    const common = [
      'COMANDOS DISPONIBLES EN EL LABORATORIO:',
      '  Navegación/Archivos : pwd, ls [-la], cd, mkdir [-p], touch, cat, echo, cp, mv, rm [-r], head, tail, wc, stat',
      '  Permisos/Búsqueda   : chmod <octal|+x>, chown, grep, find',
      '  Sistema/Red         : whoami, id, uname -a, ps, kill <pid>, df, free, ip a, ping, ss, apt, clear, history',
    ];
    if (this.profile === 'kali') {
      common.push('  Auditoría Kali Lab  : nmap [-sV] <ip/rango>, ss -tulnp, curl <url>, dig <host>, whois');
    }
    return common.join('\n');
  }

  _cmdLs(args) {
    const flags = args.filter((a) => a.startsWith('-')).join('');
    const showAll = flags.includes('a');
    const longFmt = flags.includes('l');
    const targetArg = args.find((a) => !a.startsWith('-')) || '.';
    const node = this.fs.getNode(targetArg);

    if (!node) return `ls: no se puede acceder a '${targetArg}': No existe el archivo o el directorio`;
    if (node.type === 'file') {
      return longFmt
        ? `${this.fs.formatPermsString(node)} 1 ${node.owner} ${node.group} ${String(node.content.length).padStart(4)} ${targetArg}`
        : targetArg;
    }

    let entries = Object.entries(node.children);
    if (!showAll) {
      entries = entries.filter(([name]) => !name.startsWith('.'));
    }
    entries.sort(([a], [b]) => a.localeCompare(b));

    if (!longFmt) {
      return entries.map(([name, n]) => (n.type === 'dir' ? `${name}/` : name)).join('  ');
    }

    const lines = [];
    if (showAll) {
      lines.push(`drwxr-xr-x 2 ${node.owner} ${node.group}   40 .`);
      lines.push(`drwxr-xr-x 2 root root     40 ..`);
    }
    for (const [name, child] of entries) {
      const size = child.type === 'dir' ? 4096 : child.content.length;
      const suffix = child.type === 'dir' ? '/' : '';
      lines.push(
        `${this.fs.formatPermsString(child)} 1 ${child.owner.padEnd(6)} ${child.group.padEnd(6)} ${String(size).padStart(5)} ${name}${suffix}`
      );
    }
    return lines.join('\n');
  }

  _cmdMkdir(args) {
    const pFlag = args.includes('-p');
    const targets = args.filter((a) => !a.startsWith('-'));
    if (!targets.length) return 'mkdir: falta un operando';
    const errors = [];
    for (const t of targets) {
      const res = pFlag ? this.fs.mkdirp(t) : this.fs.mkdir(t);
      if (!res.ok) errors.push(res.error);
    }
    return errors.join('\n');
  }

  _cmdTouch(args) {
    if (!args.length) return 'touch: falta un operando de archivo';
    for (const f of args) {
      const existing = this.fs.getNode(f);
      if (!existing) {
        const res = this.fs.writeFile(f, '', '644');
        if (!res.ok) return res.error;
      }
    }
    return '';
  }

  _cmdCat(args) {
    if (!args.length) return 'cat: falta indicar archivo';
    const out = [];
    for (const f of args) {
      const node = this.fs.getNode(f);
      if (!node) {
        out.push(`cat: ${f}: No existe el archivo o el directorio`);
      } else if (node.type === 'dir') {
        out.push(`cat: ${f}: Es un directorio`);
      } else {
        out.push(node.content.replace(/\n$/, ''));
      }
    }
    return out.join('\n');
  }

  _cmdRm(args) {
    const recursive = args.some((a) => a.startsWith('-') && (a.includes('r') || a.includes('R')));
    const targets = args.filter((a) => !a.startsWith('-'));
    if (!targets.length) return 'rm: falta un operando';
    const errs = [];
    for (const t of targets) {
      const res = this.fs.remove(t, recursive);
      if (!res.ok) errs.push(res.error);
    }
    return errs.join('\n');
  }

  _cmdCp(args) {
    const clean = args.filter((a) => !a.startsWith('-'));
    if (clean.length < 2) return 'cp: faltan operandos (uso: cp origen destino)';
    const [srcPath, dstPath] = clean;
    const srcNode = this.fs.getNode(srcPath);
    if (!srcNode) return `cp: no se puede efectuar stat sobre '${srcPath}': No existe`;
    if (srcNode.type === 'dir' && !args.some((a) => a.includes('r'))) {
      return `cp: se omite el directorio '${srcPath}' (usa -r)`;
    }
    const dstNode = this.fs.getNode(dstPath);
    let finalDest = dstPath;
    if (dstNode && dstNode.type === 'dir') {
      const base = srcPath.split('/').filter(Boolean).pop();
      finalDest = `${this.fs.resolvePath(dstPath)}/${base}`;
    }
    if (srcNode.type === 'file') {
      const res = this.fs.writeFile(finalDest, srcNode.content, srcNode.perms);
      return res.ok ? '' : res.error;
    }
    const { parent, name } = this.fs._getParentAndName(finalDest);
    if (!parent || parent.type !== 'dir') return `cp: destino inválido '${dstPath}'`;
    parent.children[name] = this.fs.cloneNode(srcNode);
    return '';
  }

  _cmdMv(args) {
    if (args.length < 2) return 'mv: faltan operandos (uso: mv origen destino)';
    const cpErr = this._cmdCp(['-r', args[0], args[1]]);
    if (cpErr) return cpErr;
    const rmRes = this.fs.remove(args[0], true);
    return rmRes.ok ? '' : rmRes.error;
  }

  _cmdChmod(args) {
    if (args.length < 2) return 'chmod: uso: chmod <modo> <archivo>';
    const [mode, target] = args;
    const node = this.fs.getNode(target);
    if (!node) return `chmod: no se puede acceder a '${target}': No existe`;

    if (/^[0-7]{3}$/.test(mode)) {
      node.perms = mode;
      return '';
    }
    if (mode === '+x' || mode === 'u+x') {
      const digits = node.perms.split('').map(Number);
      digits[0] = digits[0] | 1;
      node.perms = digits.join('');
      return '';
    }
    return `chmod: modo '${mode}' no reconocido en lab (usa octal ej. 750 o +x)`;
  }

  _cmdChown(args) {
    if (args.length < 2) return 'chown: uso: chown <usuario> <archivo>';
    const [ownerSpec, target] = args;
    const node = this.fs.getNode(target);
    if (!node) return `chown: no se puede acceder a '${target}': No existe`;
    const [u, g] = ownerSpec.split(':');
    if (u) node.owner = u;
    if (g) node.group = g;
    return '';
  }

  _cmdGrep(args) {
    const clean = args.filter((a) => !a.startsWith('-'));
    if (clean.length < 2) return 'grep: uso: grep <patrón> <archivo>';
    const [pattern, file] = clean;
    const node = this.fs.getNode(file);
    if (!node || node.type !== 'file') return `grep: ${file}: Archivo no encontrado`;
    const ignoreCase = args.includes('-i');
    return node.content
      .split('\n')
      .filter((l) =>
        ignoreCase ? l.toLowerCase().includes(pattern.toLowerCase()) : l.includes(pattern)
      )
      .join('\n');
  }

  _cmdFind(args) {
    const startPath = args[0] && !args[0].startsWith('-') ? args[0] : '.';
    const nameIdx = args.indexOf('-name');
    const nameFilter = nameIdx !== -1 ? args[nameIdx + 1]?.replace(/\*/g, '') : null;
    const startNode = this.fs.getNode(startPath);
    if (!startNode) return `find: '${startPath}': No existe`;

    const results = [];
    const walk = (node, currPath) => {
      if (!nameFilter || currPath.includes(nameFilter)) {
        results.push(currPath);
      }
      if (node.type === 'dir') {
        for (const [k, v] of Object.entries(node.children)) {
          walk(v, currPath === '/' ? `/${k}` : `${currPath}/${k}`);
        }
      }
    };
    walk(startNode, this.fs.resolvePath(startPath));
    return results.join('\n');
  }

  _cmdFileInspect(cmd, args) {
    const nIdx = args.indexOf('-n');
    const count = nIdx !== -1 ? Number(args[nIdx + 1]) || 5 : 5;
    const fileArg = args.find((a, i) => !a.startsWith('-') && (nIdx === -1 || i !== nIdx + 1));
    if (!fileArg) return `${cmd}: falta indicar archivo`;
    const node = this.fs.getNode(fileArg);
    if (!node) return `${cmd}: no se puede acceder a '${fileArg}': No existe`;

    if (cmd === 'stat') {
      return [
        `  Fichero: ${this.fs.resolvePath(fileArg)}`,
        `  Tipo: ${node.type === 'dir' ? 'directorio' : 'fichero regular'}`,
        `  Acceso: (${node.perms}/${this.fs.formatPermsString(node)})  Uid: (${node.owner})  Gid: (${node.group})`,
      ].join('\n');
    }
    if (node.type === 'dir') return `${cmd}: ${fileArg}: Es un directorio`;
    const lines = node.content.replace(/\n$/, '').split('\n');
    if (cmd === 'head') return lines.slice(0, count).join('\n');
    if (cmd === 'tail') return lines.slice(-count).join('\n');
    if (cmd === 'wc') {
      const words = node.content.trim() ? node.content.trim().split(/\s+/).length : 0;
      return `${lines.length} ${words} ${node.content.length} ${fileArg}`;
    }
    return '';
  }

  _cmdIp() {
    const ip = this.profile === 'kali' ? '192.168.56.50/24' : '192.168.56.15/24';
    return [
      '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN',
      '    inet 127.0.0.1/8 scope host lo',
      '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP',
      `    inet ${ip} brd 192.168.56.255 scope global eth0`,
    ].join('\n');
  }

  _cmdPing(args) {
    const target = args.find((a) => !a.startsWith('-'));
    if (!target) return 'ping: falta dirección de destino';
    const known = ['127.0.0.1', 'localhost', '192.168.56.1', '192.168.56.10', '192.168.56.20', 'dam1-web'];
    if (known.includes(target)) {
      return [
        `PING ${target} (${target}) 56(84) bytes of data.`,
        `64 bytes from ${target}: icmp_seq=1 ttl=64 time=0.42 ms`,
        `64 bytes from ${target}: icmp_seq=2 ttl=64 time=0.39 ms`,
        `--- ${target} ping statistics ---`,
        '2 packets transmitted, 2 received, 0% packet loss',
      ].join('\n');
    }
    return `PING ${target}: Host de destino inaccesible en la red virtual de laboratorio.`;
  }

  _cmdNmap(args) {
    const target = args.find((a) => !a.startsWith('-')) || '';
    if (!target) return 'Nmap 7.94 (Lab DAM1): especifica una IP o subred (ej. 192.168.56.10 o 192.168.56.0/24)';

    if (target === '192.168.56.0/24') {
      return [
        'Starting Nmap 7.94 ( https://nmap.org ) [ENTORNO LAB DAM1]',
        'Nmap scan report for gateway (192.168.56.1) — Host is up (0.0005s latency).',
        'Nmap scan report for dam1-web (192.168.56.10) — Host is up (0.0008s latency).',
        '  PORT   STATE SERVICE',
        '  22/tcp open  ssh',
        '  80/tcp open  http',
        'Nmap scan report for dam1-db (192.168.56.20) — Host is up (0.0009s latency).',
        '  PORT     STATE SERVICE',
        '  5432/tcp open  postgresql',
        'Nmap done: 256 IP addresses (3 hosts up) scanned in 1.42 seconds',
      ].join('\n');
    }

    if (target === '192.168.56.10' || target === 'dam1-web') {
      const sv = args.includes('-sV');
      return [
        'Starting Nmap 7.94 (Lab DAM1)',
        'Nmap scan report for dam1-web (192.168.56.10)',
        'Host is up (0.0007s latency).',
        'PORT   STATE SERVICE' + (sv ? ' VERSION' : ''),
        '22/tcp open  ssh' + (sv ? '     OpenSSH 9.6p1 Ubuntu' : ''),
        '80/tcp open  http' + (sv ? '    nginx 1.24.0 (Ubuntu)' : ''),
        'Nmap done: 1 IP address (1 host up) scanned in 0.31 seconds',
      ].join('\n');
    }

    if (target === '192.168.56.20' || target === 'dam1-db') {
      return [
        'Starting Nmap 7.94 (Lab DAM1)',
        'Nmap scan report for dam1-db (192.168.56.20)',
        'Host is up (0.0009s latency).',
        'PORT     STATE SERVICE',
        '5432/tcp open  postgresql',
      ].join('\n');
    }

    return `Nmap: el objetivo '${target}' está fuera de la red de laboratorio autorizada (192.168.56.0/24).`;
  }

  _cmdWhois(args) {
    const target = args[0] || 'dam1.local';
    return `Domain Name: ${target}\nRegistry: DAM1-LAB-NIC\nStatus: active (entorno educativo aislado)`;
  }

  _cmdDig(args) {
    const host = args[0] || 'dam1-web';
    const ip = host.includes('db') ? '192.168.56.20' : '192.168.56.10';
    return `;; ANSWER SECTION:\n${host}.   60   IN   A   ${ip}`;
  }

  _cmdCurl(args) {
    const url = args.find((a) => !a.startsWith('-')) || '';
    if (url.includes('192.168.56.10') || url.includes('dam1-web')) {
      return '<!doctype html><html><title>DAM1 Web Lab</title><body><h1>Servidor Nginx DAM1 Activo</h1></body></html>';
    }
    return `curl: (6) No se pudo resolver '${url}' en la red aislada de laboratorio.`;
  }

  /**
   * Evalúa los criterios declarativos definidos en el JSON de cada lección.
   */
  evaluateChecks(checks = []) {
    return checks.map((chk) => {
      let passed = false;
      switch (chk.type) {
        case 'dirExists': {
          const n = this.fs.getNode(chk.path);
          passed = Boolean(n && n.type === 'dir');
          break;
        }
        case 'fileExists': {
          const n = this.fs.getNode(chk.path);
          passed = Boolean(n && n.type === 'file');
          break;
        }
        case 'filePerms': {
          const n = this.fs.getNode(chk.path);
          passed = Boolean(n && n.perms === String(chk.perms));
          break;
        }
        case 'fileContains': {
          const n = this.fs.getNode(chk.path);
          passed = Boolean(
            n &&
              n.type === 'file' &&
              n.content.toLowerCase().includes(String(chk.text || '').toLowerCase())
          );
          break;
        }
        case 'cwdIs': {
          passed = this.fs.cwd === this.fs.resolvePath(chk.path);
          break;
        }
        case 'commandRegex': {
          const re = new RegExp(chk.pattern, 'i');
          passed = this.history.some((cmd) => re.test(cmd));
          break;
        }
        case 'processKilled': {
          passed = !this.processes.some((p) => p.pid === Number(chk.pid));
          break;
        }
        default:
          passed = false;
      }
      return {
        label: chk.label,
        passed,
      };
    });
  }
}
