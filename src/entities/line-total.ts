/** Total efetivo de uma linha: valor unitario x quantidade, arredondado em centavos. */
export function lineTotal(line: { value: number; quantity: number }): number {
  return Math.round(line.value * line.quantity * 100) / 100
}
