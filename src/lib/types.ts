export type PlayerPosition = "GB" | "DEF" | "MIL" | "ATT";

export type PreferredFoot = "gauche" | "droit" | "ambidextre";

export type PlayerRole = "starter" | "substitute";

export type Player = {
  id: string;
  /** Nom complet legacy (synchronisé avec prénom + nom) */
  name: string;
  first_name: string;
  last_name: string;
  /** Téléphone parent 1 */
  parent_phone_1: string;
  /** Téléphone parent 2 */
  parent_phone_2: string;
  /** Notes médicales / maladies possibles (allergies, asthme…) */
  medical_notes: string;
  /** Points techniques / tactiques à travailler */
  work_points: string;
  /** Jeton pour lien public de partage (page parents) */
  share_token: string;
  position: PlayerPosition;
  jersey_number: number;
  preferred_foot: PreferredFoot;
  /** Matches left before the player is available again */
  injury_remaining_matches: number;
  injury_return_slot: number | null;
  injury_return_role: PlayerRole | null;
  injury_return_match_id: string | null;
  /** Matchs de suspension restants (carton rouge) */
  suspension_remaining_matches: number;
  /** Jours / matchs de maladie restants */
  illness_remaining_matches: number;
  /** Cartons jaunes cumulés (pas de limite) */
  yellow_cards: number;
  /** Buts cumulés sur toute la carrière (tous matchs) */
  goals: number;
  /** Passes décisives cumulées sur toute la carrière */
  assists: number;
  /** Départage manuel du classement à égalité de buts / passes */
  rank_tiebreak: number;
  created_at: string;
  updated_at: string;
};

export function isPlayerInjured(player: Player): boolean {
  return (player.injury_remaining_matches ?? 0) > 0;
}

export function isPlayerSuspended(player: Player): boolean {
  return (player.suspension_remaining_matches ?? 0) > 0;
}

export function isPlayerIll(player: Player): boolean {
  return (player.illness_remaining_matches ?? 0) > 0;
}

/** Blessé, malade ou suspendu : indisponible pour la feuille de match */
export function isPlayerUnavailable(player: Player): boolean {
  return (
    isPlayerInjured(player) || isPlayerIll(player) || isPlayerSuspended(player)
  );
}

/** Maximum de joueurs blessés en même temps dans l'effectif */
export const MAX_INJURED_PLAYERS = 3;

export type MatchVenue = "domicile" | "exterieur" | "neutre";

export type MatchFormat = "11" | "5";

export type SimulationEventType =
  | "goal"
  | "yellow"
  | "red"
  | "injury"
  | "sub"
  | "chance"
  | "kickoff"
  | "halftime"
  | "fulltime";

export type SimulationEvent = {
  minute: number;
  type: SimulationEventType;
  team: "home" | "away" | "neutral";
  playerName?: string;
  playerId?: string;
  /** Passeur décisif (but domicile) */
  assistPlayerName?: string;
  assistPlayerId?: string;
  replacementName?: string;
  replacementId?: string;
  text: string;
  /**
   * Rang chronologique du but (1 = 1er but) quand saisi sans minute réelle.
   * Affiché comme « 1er but », « 2e but »… dans le résumé.
   */
  goalOrder?: number;
};

export type MatchSheet = {
  id: string;
  title: string;
  opponent: string | null;
  match_date: string | null;
  match_format: MatchFormat;
  /** Durée du match en minutes (ex. 80) */
  match_duration_minutes: number;
  formation: string;
  opponent_formation: string;
  venue: MatchVenue;
  /** Nom libre du terrain */
  pitch_name: string | null;
  /** Consignes tactiques du match (texte libre) */
  match_instructions: string;
  /** Checklist jour J (maillots, ballons, collation…) */
  match_checklist: Array<{ id: string; label: string; done: boolean }>;
  /** Infos pratiques pour la convocation (heure, RDV, tenue…) */
  callup_info: string;
  /** Capitaine du match */
  captain_player_id: string | null;
  /** Plans corners / coups francs (rôles + note) */
  set_pieces: unknown;
  /** Jeton public pour /partage/feuille/[token] (QR parents) */
  share_token?: string | null;
  kit_color: string;
  opponent_kit_color: string;
  home_score: number | null;
  away_score: number | null;
  simulation_events: SimulationEvent[];
  simulated_at: string | null;
  /** Photo d'après-match (URL ou data-URL) */
  after_match_photo: string | null;
  /** Vidéo d'avant-match (URL ou data-URL) */
  before_match_video: string | null;
  /** Vidéo d'après-match (URL ou data-URL) */
  after_match_video: string | null;
  created_at: string;
  updated_at: string;
};

export type TeamProfile = {
  id: boolean;
  name: string;
  coach_name: string;
  /** Devise du club */
  motto: string;
  kit_color: string;
  /** URL ou data-URL du logo du club */
  logo_url: string | null;
  updated_at: string;
};

/** Métrique d’un objectif lié aux stats (mise à jour auto) */
export type SeasonObjectiveMetric =
  | "team_goals"
  | "team_wins"
  | "team_points"
  | "clean_sheets"
  | "squad_goals"
  | "player_goals";

/** Objectif de saison (libre ou lié à une stat) */
export type SeasonObjective = {
  id: string;
  title: string;
  done: boolean;
  sort_order: number;
  /** Si défini + target : progression auto depuis les stats */
  metric: SeasonObjectiveMetric | null;
  target: number | null;
  /** Pour metric = player_goals */
  player_id: string | null;
  created_at: string;
  updated_at: string;
};

/** Entrée d’un onze type (titulaire ou remplaçant) */
export type TypicalLineupEntry = {
  player_id: string;
  role: PlayerRole;
  slot_index: number;
};

export type MatchSheetPlayer = {
  id: string;
  match_sheet_id: string;
  player_id: string;
  role: PlayerRole;
  slot_index: number;
  created_at: string;
  player?: Player;
};

export const POSITION_LABELS: Record<PlayerPosition, string> = {
  GB: "Gardien",
  DEF: "Défenseur",
  MIL: "Milieu",
  ATT: "Attaquant",
};

export const POSITIONS: PlayerPosition[] = ["GB", "DEF", "MIL", "ATT"];

export const FOOT_LABELS: Record<PreferredFoot, string> = {
  gauche: "Gauche",
  droit: "Droit",
  ambidextre: "Ambidextre",
};

export const PREFERRED_FEET: PreferredFoot[] = [
  "droit",
  "gauche",
  "ambidextre",
];

export const VENUE_LABELS: Record<MatchVenue, string> = {
  domicile: "Domicile",
  exterieur: "Extérieur",
  neutre: "Terrain neutre",
};

export const VENUES: MatchVenue[] = ["domicile", "exterieur", "neutre"];

export const FORMAT_LABELS: Record<MatchFormat, string> = {
  "11": "Foot à 11",
  "5": "Foot à 5 (salle)",
};

export const MATCH_FORMATS: MatchFormat[] = ["11", "5"];

export type TrainingFocus =
  | "technique"
  | "physique"
  | "endurance"
  | "tactique"
  | "match"
  | "recuperation";

export type Weekday =
  | "lundi"
  | "mardi"
  | "mercredi"
  | "jeudi"
  | "vendredi"
  | "samedi"
  | "dimanche";

export type TrainingObjective =
  | "possession"
  | "finition"
  | "jeu_de_tete"
  | "transitions"
  | "pressing"
  | "set_pieces"
  | "condition"
  | "cohesion"
  | "autre";

export type TrainingSession = {
  id: string;
  title: string;
  weekday: Weekday;
  session_date: string | null;
  start_time: string | null;
  end_time: string | null;
  focus: TrainingFocus;
  objective: TrainingObjective | string | null;
  location: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export const TRAINING_FOCUS_LABELS: Record<TrainingFocus, string> = {
  technique: "Technique",
  physique: "Physique",
  endurance: "ENDURENCE",
  tactique: "Tactique",
  match: "Match entraînement",
  recuperation: "Récupération",
};

export const TRAINING_FOCUSES: TrainingFocus[] = [
  "technique",
  "physique",
  "endurance",
  "tactique",
  "match",
  "recuperation",
];

export const TRAINING_OBJECTIVE_LABELS: Record<TrainingObjective, string> = {
  possession: "Possession / conservation",
  finition: "Finition / buts",
  jeu_de_tete: "Jeu de tête",
  transitions: "Transitions",
  pressing: "Pressing / intensité",
  set_pieces: "Coups de pied arrêtés",
  condition: "Condition physique",
  cohesion: "Cohésion d'équipe",
  autre: "Autre",
};

export const TRAINING_OBJECTIVES: TrainingObjective[] = [
  "possession",
  "finition",
  "jeu_de_tete",
  "transitions",
  "pressing",
  "set_pieces",
  "condition",
  "cohesion",
  "autre",
];

export function trainingObjectiveLabel(value: string | null | undefined) {
  if (!value) return null;
  return (
    TRAINING_OBJECTIVE_LABELS[value as TrainingObjective] ?? value
  );
}

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  lundi: "Lundi",
  mardi: "Mardi",
  mercredi: "Mercredi",
  jeudi: "Jeudi",
  vendredi: "Vendredi",
  samedi: "Samedi",
  dimanche: "Dimanche",
};

export const WEEKDAYS: Weekday[] = [
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
  "dimanche",
];

export type TrainingAttendance = {
  id: string;
  training_session_id: string;
  player_id: string;
  present: boolean;
  created_at: string;
  updated_at: string;
};

/** Prénom affiché (premier mot du nom du joueur). */
export function playerFirstName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "Joueur";
  return trimmed.split(/\s+/)[0] ?? trimmed;
}
