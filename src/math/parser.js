// A small, safe expression compiler for y = f(x). No eval() is used.
// compile("2sin(x) + |x-3|") -> { fn: (x) => number, pretty: string }

const EPS = 1e-9;

// ---------- special functions ----------
const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
  1.5056327351493116e-7,
];

export function gamma(z) {
  if (!Number.isFinite(z)) return z === Infinity ? Infinity : NaN;
  if (z <= 0 && Math.abs(z - Math.round(z)) < 1e-12) return NaN; // poles
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  if (z > 171.6) return Infinity;
  const x = z - 1;
  let a = LANCZOS[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
}

function factorial(n) {
  if (Math.abs(n - Math.round(n)) < 1e-12) {
    const k = Math.round(n);
    if (k < 0) return NaN;
    if (k > 170) return Infinity;
    let r = 1;
    for (let i = 2; i <= k; i++) r *= i;
    return r;
  }
  return gamma(n + 1);
}

// Real-valued power that also handles odd roots of negatives, e.g. x^(1/3).
function power(b, e) {
  if (b >= 0 || Number.isInteger(e)) return Math.pow(b, e);
  for (let q = 3; q <= 99; q += 2) {
    const p = e * q;
    if (Math.abs(p - Math.round(p)) < EPS) {
      const sign = Math.abs(Math.round(p)) % 2 === 1 ? -1 : 1;
      return sign * Math.pow(-b, e);
    }
  }
  return NaN;
}

const mod = (a, b) => (b === 0 ? NaN : a - b * Math.floor(a / b));

function root(n, v) {
  return power(v, 1 / n);
}

function gcd2(a, b) {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a;
}

function nCr(n, r) {
  if (r < 0 || r > n) return 0;
  return factorial(n) / (factorial(r) * factorial(n - r));
}

function erf(v) {
  const t = 1 / (1 + 0.5 * Math.abs(v));
  const y =
    t *
    Math.exp(
      -v * v - 1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 +
        t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return v >= 0 ? 1 - y : y - 1;
}

// name -> [implementation, minArgs, maxArgs]
const FUNCTIONS = {
  sin: [Math.sin, 1, 1],
  cos: [Math.cos, 1, 1],
  tan: [Math.tan, 1, 1],
  cot: [(v) => 1 / Math.tan(v), 1, 1],
  sec: [(v) => 1 / Math.cos(v), 1, 1],
  csc: [(v) => 1 / Math.sin(v), 1, 1],
  cosec: [(v) => 1 / Math.sin(v), 1, 1],
  asin: [Math.asin, 1, 1],
  acos: [Math.acos, 1, 1],
  atan: [Math.atan, 1, 1],
  arcsin: [Math.asin, 1, 1],
  arccos: [Math.acos, 1, 1],
  arctan: [Math.atan, 1, 1],
  acot: [(v) => Math.PI / 2 - Math.atan(v), 1, 1],
  asec: [(v) => Math.acos(1 / v), 1, 1],
  acsc: [(v) => Math.asin(1 / v), 1, 1],
  sinh: [Math.sinh, 1, 1],
  cosh: [Math.cosh, 1, 1],
  tanh: [Math.tanh, 1, 1],
  coth: [(v) => 1 / Math.tanh(v), 1, 1],
  sech: [(v) => 1 / Math.cosh(v), 1, 1],
  csch: [(v) => 1 / Math.sinh(v), 1, 1],
  asinh: [Math.asinh, 1, 1],
  acosh: [Math.acosh, 1, 1],
  atanh: [Math.atanh, 1, 1],
  sqrt: [Math.sqrt, 1, 1],
  cbrt: [Math.cbrt, 1, 1],
  root: [root, 2, 2],
  abs: [Math.abs, 1, 1],
  exp: [Math.exp, 1, 1],
  ln: [Math.log, 1, 1],
  log: [(a, b) => (b === undefined ? Math.log10(a) : Math.log(b) / Math.log(a)), 1, 2],
  log2: [Math.log2, 1, 1],
  log10: [Math.log10, 1, 1],
  floor: [Math.floor, 1, 1],
  gif: [Math.floor, 1, 1],
  ceil: [Math.ceil, 1, 1],
  lif: [Math.ceil, 1, 1],
  round: [Math.round, 1, 1],
  trunc: [Math.trunc, 1, 1],
  frac: [(v) => v - Math.floor(v), 1, 1],
  fpf: [(v) => v - Math.floor(v), 1, 1],
  sign: [Math.sign, 1, 1],
  sgn: [Math.sign, 1, 1],
  signum: [Math.sign, 1, 1],
  fact: [factorial, 1, 1],
  factorial: [factorial, 1, 1],
  gamma: [gamma, 1, 1],
  min: [Math.min, 1, 12],
  max: [Math.max, 1, 12],
  mod: [mod, 2, 2],
  clamp: [(v, a, b) => Math.min(Math.max(v, a), b), 3, 3],
  step: [(v) => (v >= 0 ? 1 : 0), 1, 1],
  heaviside: [(v) => (v >= 0 ? 1 : 0), 1, 1],
  pow: [power, 2, 2],
  hypot: [Math.hypot, 1, 6],
  atan2: [Math.atan2, 2, 2],
  gcd: [gcd2, 2, 2],
  ncr: [nCr, 2, 2],
  npr: [(n, r) => (r < 0 || r > n ? 0 : factorial(n) / factorial(n - r)), 2, 2],
  erf: [erf, 1, 1],
  sinc: [(v) => (v === 0 ? 1 : Math.sin(v) / v), 1, 1],
};

// Other spellings people naturally type.
const ALIASES = {
  sine: 'sin', cosine: 'cos', tangent: 'tan', cotangent: 'cot', secant: 'sec', cosecant: 'csc',
  arcsec: 'asec', arccsc: 'acsc', arccosec: 'acsc', arccot: 'acot',
  arcsinh: 'asinh', arccosh: 'acosh', arctanh: 'atanh',
  absolute: 'abs', modulus: 'abs', ceiling: 'ceil', signof: 'sign',
  sqroot: 'sqrt', cuberoot: 'cbrt', lg: 'log10',
};
for (const [alias, name] of Object.entries(ALIASES)) FUNCTIONS[alias] = FUNCTIONS[name];

const CONSTANTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2 };

export const FUNCTION_NAMES = Object.keys(FUNCTIONS);

const editDistance = (a, b) => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = row[j];
      row[j] = Math.min(up + 1, row[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return row[b.length];
};

// A plain-language explanation for a word the game does not know.
function explainWord(word) {
  if (word[0] === 'y') return 'Use only x on the right side. "y =" is already written for you';
  if (word.startsWith('theta') || word[0] === 't' && word.length === 1) return 'The only variable is x';
  const close = word.length > 1
    ? FUNCTION_NAMES.map((n) => [editDistance(word, n), n]).sort((p, q) => p[0] - q[0])[0]
    : null;
  if (close && close[0] <= (word.length > 4 ? 2 : 1)) return `Unknown word "${word}". Did you mean ${close[1]}?`;
  if (word.length === 1) return `"${word}" is not allowed. x is the only variable, so type a number instead`;
  return `Unknown word "${word}". Open "All functions" to see what you can write`;
}

const BAD_SYMBOLS = {
  '=': 'Write only the right side of y = f(x), with no second "="',
  '<': 'Inequalities are not allowed, only y = f(x)',
  '>': 'Inequalities are not allowed, only y = f(x)',
  '≤': 'Inequalities are not allowed, only y = f(x)',
  '≥': 'Inequalities are not allowed, only y = f(x)',
  '_': 'For a log base, write log(base, x)',
  '∞': 'Infinity cannot be used',
  '±': 'A function has one value: use + or -, not ±',
  '?': 'Remove the "?"',
  '\\': 'LaTeX is not supported. Type sqrt(x), pi, x/2',
};

// Longest names first, so "asinh" wins over "asin" and "exp" over "e".
const WORDS = [...Object.keys(FUNCTIONS), ...Object.keys(CONSTANTS), 'x'].sort(
  (a, b) => b.length - a.length
);

// ---------- tokenizer ----------
function tokenize(src) {
  const s = src
    .toLowerCase()
    .replace(/π/g, 'pi')
    .replace(/τ/g, 'tau')
    .replace(/φ/g, 'phi')
    .replace(/√/g, 'sqrt')
    .replace(/∛/g, 'cbrt')
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/\*\*/g, '^');

  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i));
      if (!m) throw new Error(`Unexpected "${c}"`);
      tokens.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
    } else if (/[a-z]/.test(c)) {
      const word = WORDS.find((w) => s.startsWith(w, i));
      if (!word) {
        throw new Error(explainWord(/^[a-z]+/.exec(s.slice(i))[0]));
      }
      if (word === 'x') tokens.push({ t: 'x' });
      else if (word in FUNCTIONS) tokens.push({ t: 'fn', v: word });
      else tokens.push({ t: 'const', v: word });
      i += word.length;
    } else if ('+-*/^!%(),|[]{}°'.includes(c)) {
      tokens.push({ t: c });
      i++;
    } else {
      throw new Error(BAD_SYMBOLS[c] ?? `The symbol "${c}" is not allowed`);
    }
  }
  return tokens;
}

// ---------- parser ----------
// Each node is { f: (x) => number, s: string }.
function parse(tokens) {
  let pos = 0;
  let barDepth = 0;
  let depth = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const expect = (t) => {
    const tok = next();
    if (!tok || tok.t !== t) throw new Error(`Missing "${t}"`);
  };

  const startsPrimary = (tok) => {
    if (!tok) return false;
    if (['num', 'x', 'const', 'fn', '(', '[', '{'].includes(tok.t)) return true;
    return tok.t === '|' && barDepth === 0;
  };

  function expression() {
    if (++depth > 200) throw new Error('Equation is nested too deeply');
    let left = term();
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = next().t;
      const a = left.f;
      const right = term();
      const b = right.f;
      left = {
        f: op === '+' ? (x) => a(x) + b(x) : (x) => a(x) - b(x),
        s: `${left.s} ${op} ${right.s}`,
      };
    }
    depth--;
    return left;
  }

  function term() {
    let left = unary();
    for (;;) {
      const tok = peek();
      if (!tok) break;
      const a = left.f;
      if (tok.t === '*' || tok.t === '/' || tok.t === '%') {
        next();
        const right = unary();
        const b = right.f;
        if (tok.t === '*') left = { f: (x) => a(x) * b(x), s: `${left.s}·${right.s}` };
        else if (tok.t === '/') left = { f: (x) => a(x) / b(x), s: `${left.s} / ${right.s}` };
        else left = { f: (x) => mod(a(x), b(x)), s: `${left.s} mod ${right.s}` };
      } else if (startsPrimary(tok)) {
        const right = powerExpr(); // implicit multiplication: 2x, 3sin(x)
        const b = right.f;
        left = { f: (x) => a(x) * b(x), s: `${left.s}·${right.s}` };
      } else break;
    }
    return left;
  }

  function unary() {
    const tok = peek();
    if (tok && (tok.t === '-' || tok.t === '+')) {
      next();
      if (++depth > 200) throw new Error('Equation is nested too deeply');
      const inner = unary();
      depth--;
      if (tok.t === '+') return inner;
      const a = inner.f;
      return { f: (x) => -a(x), s: `-${inner.s}` };
    }
    return powerExpr();
  }

  function powerExpr() {
    const base = postfix();
    if (peek() && peek().t === '^') {
      next();
      const exp = unary(); // right associative, allows 2^-x
      const a = base.f;
      const b = exp.f;
      return { f: (x) => power(a(x), b(x)), s: `${base.s}^${exp.s}` };
    }
    return base;
  }

  function postfix() {
    let node = primary();
    while (peek() && (peek().t === '!' || peek().t === '°')) {
      const op = next().t;
      const a = node.f;
      node = op === '!'
        ? { f: (x) => factorial(a(x)), s: `${node.s}!` }
        : { f: (x) => (a(x) * Math.PI) / 180, s: `${node.s}°` };
    }
    return node;
  }

  function group(close, wrap, open, shut) {
    const saved = barDepth;
    barDepth = 0;
    const inner = expression();
    barDepth = saved;
    expect(close);
    const a = inner.f;
    return { f: wrap ? (x) => wrap(a(x)) : a, s: `${open}${inner.s}${shut}` };
  }

  function primary() {
    const tok = next();
    if (!tok) throw new Error('Equation is incomplete');
    if (tok.t === ')' || tok.t === ']' || tok.t === '}') throw new Error(`Something is missing before "${tok.t}"`);
    switch (tok.t) {
      case 'num': {
        const v = tok.v;
        return { f: () => v, s: String(v) };
      }
      case 'x':
        return { f: (x) => x, s: 'x' };
      case 'const': {
        const v = CONSTANTS[tok.v];
        return { f: () => v, s: tok.v === 'pi' ? 'π' : tok.v };
      }
      case '(':
        return group(')', null, '(', ')');
      case '[':
        return group(']', Math.floor, '⌊', '⌋');
      case '{':
        return group('}', (v) => v - Math.floor(v), '{', '}');
      case '|': {
        barDepth++;
        const inner = expression();
        barDepth--;
        expect('|');
        const a = inner.f;
        return { f: (x) => Math.abs(a(x)), s: `|${inner.s}|` };
      }
      case 'fn':
        return call(tok.v);
      default:
        throw new Error(`Unexpected "${tok.t}"`);
    }
  }

  function call(name) {
    const [impl, min, max] = FUNCTIONS[name];

    // sin^2(x) means (sin x)^2
    let outer = null;
    if (peek() && peek().t === '^') {
      next();
      outer = primary();
    }

    let args = [];
    if (peek() && peek().t === '(') {
      next();
      const saved = barDepth;
      barDepth = 0;
      args.push(expression());
      while (peek() && peek().t === ',') {
        next();
        args.push(expression());
      }
      barDepth = saved;
      expect(')');
    } else {
      // "sin 2x" style: take the following implicit product
      if (++depth > 200) throw new Error('Equation is nested too deeply');
      let sign = 1;
      while (peek() && peek().t === '-') {
        next();
        sign = -sign;
      }
      let node = powerExpr();
      while (startsPrimary(peek()) && peek().t !== 'fn') {
        const right = powerExpr();
        const a = node.f;
        const b = right.f;
        node = { f: (x) => a(x) * b(x), s: `${node.s}·${right.s}` };
      }
      depth--;
      if (sign < 0) {
        const a = node.f;
        node = { f: (x) => -a(x), s: `-${node.s}` };
      }
      args = [node];
    }

    if (args.length < min || args.length > max) {
      throw new Error(`${name}() needs ${min === max ? min : `${min}-${max}`} value(s)`);
    }
    const fs = args.map((a) => a.f);
    let f;
    if (fs.length === 1) {
      const a = fs[0];
      f = (x) => impl(a(x));
    } else {
      f = (x) => impl(...fs.map((g) => g(x)));
    }
    let s = `${name}(${args.map((a) => a.s).join(', ')})`;
    if (outer) {
      const base = f;
      const p = outer.f;
      f = (x) => power(base(x), p(x));
      s = `${s}^${outer.s}`;
    }
    return { f, s };
  }

  const result = expression();
  if (pos < tokens.length) {
    const tok = tokens[pos];
    throw new Error(`Unexpected "${tok.v ?? tok.t}"`);
  }
  return result;
}

export function compile(source) {
  const body = String(source).trim().replace(/^(y|f\s*\(\s*x\s*\))\s*=/i, '');
  if (!body.trim()) throw new Error('Type an equation in x');
  if (body.length > 300) throw new Error('Equation is too long');
  const node = parse(tokenize(body));
  return { fn: node.f, pretty: node.s };
}
