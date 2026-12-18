/** Petite phrase du jour — côté fun, zéro requête. */
const SPARKS = [
  "Aujourd’hui, le banc a aussi des jambes.",
  "Un corner bien tapé vaut mieux qu’un discours.",
  "Change tôt, gagne tard.",
  "Le 11 parfait n’existe pas. Le 11 du jour, si.",
  "Moins de cris, plus de consignes claires.",
  "Le score, c’est la note. La compo, c’est le devoir.",
  "Un remplaçant motivé = un match sauvé.",
  "Garde le plan B dans la poche, pas dans la tête.",
  "Les parents regardent. Les joueurs écoutent. Toi, tu choisis.",
  "Victoire ou pas : note ce qui a marché.",
  "Le maillot ne court pas tout seul.",
  "Trois passes propres avant la frappe héroïque.",
  "Si tout le monde joue, tout le monde progresse.",
  "Un match = une idée. Pas douze.",
  "Le chrono est ton ami. Pas ton juge.",
  "Le vestiaire gagne avant le coup d’envoi.",
  "Fais jouer celui qui a trop regardé.",
  "La ligue se construit match après match.",
  "Un objectif simple bat dix objectifs flous.",
  "Souviens-toi : tu es le coach, pas le 12e joueur.",
  "Pressing haut, consignes courtes.",
  "Le prochain match commence à la sortie du précédent.",
  "Respecte l’adversaire. Surprends-le quand même.",
  "Le ballon aime les pieds détendus.",
  "Si ça coince, simplifie.",
  "Un capitaine calme vaut un tableau tactique.",
  "Les minutes se méritent. Les pastilles aussi.",
  "Rire un peu. Courir beaucoup.",
  "La formation, c’est une promesse aux joueurs.",
  "Ce soir, on joue pour le plaisir… et les 3 points.",
] as const;

/** Appeler seulement côté client (après mount), pas pendant le prerender. */
export function coachSparkForToday(date: Date): string {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const now = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfYear = Math.floor((now - start) / 86_400_000);
  return SPARKS[dayOfYear % SPARKS.length]!;
}
