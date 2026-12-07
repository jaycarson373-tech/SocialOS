/** Client identity colours, in fixed order (validated for the dark surface, CVD-safe adjacent pairs). */
export const CLIENT_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef"];

export function nextClientColor(used: string[]): string {
  return CLIENT_COLORS.find((c) => !used.includes(c)) ?? CLIENT_COLORS[used.length % CLIENT_COLORS.length];
}
