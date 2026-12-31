// Everything a player may type. Used by the function palette, the typing
// suggestions and the help screen, so they always agree with each other.
// Each item: [what you type, meaning]
export const VOCABULARY = [
  ['Basics', [
    ['x', 'the only variable'], ['2x', 'multiply (also 2*x)'], ['x/2', 'divide'], ['x^2', 'power'],
    ['( )', 'brackets'], ['pi', '3.14159…'], ['e', '2.71828…'], ['tau', '2π'], ['phi', 'golden ratio'],
  ]],
  ['Modulus, sign, integer parts', [
    ['|x|', 'modulus'], ['abs(x)', 'modulus'], ['sgn(x)', 'signum'], ['sign(x)', 'signum'],
    ['gif(x)', 'greatest integer'], ['[x]', 'greatest integer'], ['floor(x)', 'round down'],
    ['ceil(x)', 'round up'], ['round(x)', 'nearest integer'], ['trunc(x)', 'drop decimals'],
    ['{x}', 'fractional part'], ['frac(x)', 'fractional part'], ['mod(x,3)', 'remainder'], ['step(x)', '0 then 1'],
  ]],
  ['Roots, exponentials, logs', [
    ['sqrt(x)', 'square root'], ['cbrt(x)', 'cube root'], ['root(4,x)', 'n-th root'], ['exp(x)', 'e^x'],
    ['ln(x)', 'natural log'], ['log(x)', 'log base 10'], ['log(2,x)', 'log base 2'], ['log2(x)', 'log base 2'],
    ['log10(x)', 'log base 10'], ['pow(x,3)', 'power'],
  ]],
  ['Trigonometry (radians)', [
    ['sin(x)', 'sine'], ['cos(x)', 'cosine'], ['tan(x)', 'tangent'], ['cot(x)', 'cotangent'],
    ['sec(x)', 'secant'], ['csc(x)', 'cosecant'], ['sin^2(x)', 'sine squared'], ['sin(30°)', 'degrees with °'],
  ]],
  ['Inverse trig', [
    ['asin(x)', 'arcsine'], ['acos(x)', 'arccosine'], ['atan(x)', 'arctangent'], ['acot(x)', 'arccotangent'],
    ['asec(x)', 'arcsecant'], ['acsc(x)', 'arccosecant'], ['atan2(x,2)', 'angle of a point'],
  ]],
  ['Hyperbolic', [
    ['sinh(x)', ''], ['cosh(x)', ''], ['tanh(x)', ''], ['coth(x)', ''], ['sech(x)', ''], ['csch(x)', ''],
    ['asinh(x)', ''], ['acosh(x)', ''], ['atanh(x)', ''],
  ]],
  ['Counting and special', [
    ['x!', 'factorial'], ['fact(x)', 'factorial'], ['gamma(x)', 'gamma'], ['ncr(5,x)', 'combinations'],
    ['npr(5,x)', 'permutations'], ['min(x,3)', 'smaller'], ['max(x,3)', 'larger'],
    ['clamp(x,-2,2)', 'keep in range'], ['hypot(x,3)', '√(x²+9)'], ['gcd(x,6)', 'common divisor'],
    ['erf(x)', 'error function'], ['sinc(x)', 'sin x / x'],
  ]],
];

export const NOT_ALLOWED =
  'Not allowed: any variable except x, a second "=", inequalities, derivatives, integrals or sums.';

// Names offered while you are typing a word.
export const NAMES = VOCABULARY.flatMap(([, items]) => items)
  .map(([text]) => /^([a-z][a-z0-9]+)\(/.exec(text)?.[1])
  .filter((name, i, all) => name && all.indexOf(name) === i)
  .concat(['pi', 'tau', 'phi']);
