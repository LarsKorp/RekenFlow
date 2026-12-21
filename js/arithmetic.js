function integer(min, max, random) {
  return min + Math.floor(random() * (max - min + 1));
}

export function problem(operation, leftOperand, rightOperand, correctAnswer) {
  return { operation, leftOperand, rightOperand, correctAnswer,
    problemKey: [operation, leftOperand, rightOperand].join(':') };
}

export function generate(settings, random = Math.random) {
  const op = settings.enabled[integer(0, settings.enabled.length - 1, random)];
  const [minA, maxA, minB, maxB] = ['ADD', 'SUB'].includes(op) ? settings.addition : settings.multiplication;
  const a = integer(minA, maxA, random);
  const b = integer(minB, maxB, random);
  switch (op) {
    case 'ADD': return problem(op, a, b, a + b);
    case 'SUB': return problem(op, a + b, a, b);
    case 'MUL': return problem(op, a, b, a * b);
    case 'DIV': return problem(op, a * b, a, b);
  }
}
